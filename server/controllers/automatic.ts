import { candidatePlans, projectLines, removeRepeatedCount } from './candidatePlans.js';
import { createHash } from 'node:crypto';
import type { StoredResume } from '../types/http.js';
import type { Request, Response } from 'express';
import { isLocal, isTest } from '../configs/runtime.js';
import Resume from '../models/Resume.js';
import { Profile } from '../routes/profileRoutes.js';
import { toInput } from '../routes/matchingRoutes.js';
import { applyVerified, recommend, searchText, projectVariant } from './optimizer.js';
import { categories, local, MatcherError, retrieval } from './localMatcher.js';
import { validResult } from './matchingResults.js';

type Input = ReturnType<typeof toInput>;

async function score(mode: string, resumes: Input[], description: string, asOf: string) {
  const result = await local('score', { mode, resumes, description, asOf });
  if (!validResult(result, mode, resumes.map(row => row.id))) {
    throw new MatcherError(502, 'Invalid score report.');
  }
  return result;
}

async function retrieve(description: string, claims: string[]) {
  if (!claims.length) return [];
  const result = retrieval(await local('retrieve', { description, claims }), claims.length);
  if (!result) throw new MatcherError(502, 'Invalid evidence results.');
  return result.rows;
}

// Rerank whole groups without detaching project links or changing employment chronology.
async function prioritize(description: string, source: Pick<StoredResume, 'skills' | 'project'>) {
  const rows = [...source.skills, ...source.project.map(p => [p.name, p.type, p.description].filter(Boolean).join(' '))];
  const hits = await retrieve(description, rows);
  const weights = new Map(hits.map(hit => [hit.index, hit.rank]));
  return <T>(items: T[], offset: number) => items.map((item, index) =>
    ({ item, weight: weights.get(index + offset) ?? 0 }))
    .sort((a, b) => b.weight - a.weight).map(row => row.item);
}

async function checkPage(draft: InstanceType<typeof Resume>) {
  const { personal_info, professional_summary, skills, project, experience, education, achievements } = draft.toObject();
  const rendered = await local('render', {
    personal_info: { ...personal_info, image: undefined }, professional_summary,
    skills, project, experience, education, achievements,
  });
  if (!rendered || typeof rendered !== 'object' || !('pdf' in rendered) ||
      typeof rendered.pdf !== 'string' || !rendered.pdf.startsWith('JVBER') ||
      !('fill' in rendered) || typeof rendered.fill !== 'number' || !(rendered.fill > 0 && rendered.fill <= 100)) {
    throw new MatcherError(502, 'Invalid TecnoAI preview.');
  }
  return rendered.fill;
}

export async function automatic(req: Request, res: Response) {
  res.set('Cache-Control', 'private, no-store');
  if (!isLocal && !isTest) return res.status(503).json({ message: 'Automatic tailoring requires local mode.' });
  const userId = req.userId;
  if (!userId) return res.sendStatus(401);
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  if (!description || description.length > 20000) return res.status(400).json({ message: 'Enter a job description up to 20,000 characters.' });
  const originals = { userId, versionRoot: null };
  const sources = await Resume.find(originals).sort({ _id: 1 }).limit(26).lean();
  if (!sources.length || sources.length > 25) {
    return res.status(422).json({ message: 'Automatic tailoring supports 1–25 originals. Use Rank resumes to select a smaller batch.' });
  }
  const profile = await Profile.findOne({ userId }).lean();
  const asOf = new Date().toISOString().slice(0, 7);
  const snapshot = (rows: { _id: unknown; updatedAt: Date }[]) =>
    JSON.stringify(rows.map(row => [row._id, row.updatedAt]));
  const key = createHash('sha256').update(JSON.stringify(['evidence-layouts-v3', asOf, description, snapshot(sources), profile?.revision])).digest('hex');
  try {
    const ranking = await score(sources.length === 1 ? 'match' : 'rank', sources.map(toInput), description, asOf);
    const best = ranking.reports[0];
    if (best.score === null) return res.status(422).json({ message: best.reason || 'Add specific job requirements.' });
    const original = sources.find(row => String(row._id) === best.id)!;
    const previous = await Resume.findOne({ userId, automaticKey: key }).select('+versionRoot').lean();
    if (previous) {
      // The user may have edited the copy. Compare its current content without overwriting it.
      if (String(previous.versionRoot) !== best.id) {
        return res.status(409).json({ message: 'The winning source changed. Compare the saved versions manually.' });
      }
      const comparison = await score('compare', [toInput(original), toInput(previous)], description, asOf);
      const { _id, title, updatedAt } = previous;
      return res.json({ ranking, comparison, saved: { _id, title, updatedAt }, reused: true });
    }

    const claims = (profile?.claims ?? []).filter(c => categories.includes(c.category) && c.status !== 'excluded');
    const hits = await retrieve(description, claims.map(searchText));
    // A verified bullet may name a project found in another original. Only its
    // name and verified text can travel across versions, never unrelated bullets.
    const names = new Set(sources.flatMap(row => row.project.map(project => project.name)));
    const extra = hits.map(hit => claims[hit.index])
      .filter(c => c.status === 'verified' && c.category === 'Projects' && c.text.includes(':'))
      .map(c => c.text.split(':')[0].trim())
      .find(name => name && names.has(name) && !original.project.some(p =>
        p.name?.trim().toLowerCase() === name.toLowerCase()));
    const base = new Resume(original);
    if (extra) base.project.push({ name: extra, description: '' });
    const suggestions = recommend(base, claims, hits);
    const verified = suggestions.filter(item => item.verified);
    const variantHits = hits.filter(hit => !!projectVariant(claims[hit.index]));
    const alternatives = recommend(base, claims, variantHits, true).filter(item => item.verified);
    const lines = original.project.flatMap(p => p.description?.split('\n') ?? []).filter(Boolean);
    const lineHits = verified.some(item => item.field === 'project') && lines.length <= 500
      ? await retrieve(description, lines) : [];
    const weights = new Map(lineHits.map(hit => [lines[hit.index], hit.rank]));
    const order = await prioritize(description, original);
    const title = original.title + ' · ' + description.split('\n')[0].slice(0, 55) + ' · ' + key.slice(0, 6);
    const plans = candidatePlans(verified, original.project.length);
    // Keep the normal plans as controls. Compare complete descriptions together
    // and individually so an unrelated rewrite cannot crowd out a stronger one.
    if (alternatives.length) {
      const groups = [alternatives];
      if (alternatives.length > 1) groups.push(...alternatives.slice(0, 6).map(item => [item]));
      for (const group of groups) {
        const retained = verified.filter(item => item.field !== 'project' ||
          !group.some(other => other.target === item.target));
        plans.push({ changes: [...retained, ...group], layout: 'full' });
      }
    }
    const candidates = plans.map(({ changes, layout }) => {
      const sort = layout !== 'original';
      const draft = new Resume({ ...original, _id: undefined, createdAt: undefined, updatedAt: undefined,
        __v: undefined, versionRoot: original._id, automaticKey: key, public: false, template: 'tecnoai', title });
      const addProject = changes.some(item => item.field === 'project' && item.target === original.project.length);
      if (addProject) draft.project.push({ name: extra, description: '' });
      // Target indexes refer to the original order. Apply before sorting.
      if (!applyVerified(draft, [...suggestions, ...alternatives], changes.map(item => item.id))) throw new MatcherError(422, 'Review profile evidence.');
      const shortened: string[] = [];
      if (sort && changes.some(item => item.field === 'project')) {
        original.project.forEach((project, index) => {
          const addition = changes.find(item => item.field === 'project' && item.target === index);
          if (addition?.projectFocus) {
            if (project.description !== addition.value) shortened.push(project.name || 'Untitled project');
            return;
          }
          if (!addition && (!project.description || layout === 'full')) return;
          const before = removeRepeatedCount(project.description ?? '', addition?.value ?? '');
          const next = projectLines(before, addition?.value ?? '', layout, weights);
          if (before.split('\n').some(line => line.trim() && !next.includes(line))) {
            shortened.push(project.name || 'Untitled project');
          }
          draft.project[index].description = next;
        });
      }
      if (sort) {
        const projects = order(draft.toObject().project.slice(0, original.project.length), original.skills.length);
        if (addProject) projects.unshift(draft.toObject().project[original.project.length]);
        draft.set('project', projects);
        draft.skills = [...order([...original.skills], 0), ...draft.skills.slice(original.skills.length)];
      }
      return { draft, changes, sort, addProject, shortened };
    });

    // Compare all layouts on the same scorecard. Stable ties retain the fuller version.
    const batch = await score('rank', candidates.map(c => toInput(c.draft)), description, asOf);
    const scores = new Map(batch.reports.map(row => [row.id, row.score ?? -1]));
    const estimate = (row: typeof candidates[number]) => scores.get(String(row.draft._id)) ?? -1;
    candidates.sort((a, b) => estimate(b) - estimate(a));
    for (const candidate of candidates) {
      if (estimate(candidate) < best.score) break;
      const { draft, changes, sort, addProject, shortened } = candidate;
      const comparison = await score('compare', [toInput(original), toInput(draft)], description, asOf);
      const after = comparison.reports[1].score;
      if (comparison.reports[0].score !== best.score || after === null || after !== estimate(candidate) || after < best.score) continue;
      let fill: number;
      try {
        fill = await checkPage(draft);
      } catch (error) {
        if (error instanceof MatcherError && error.status === 422 && sort) continue;
        throw error;
      }
      const current = await Resume.find(originals).select('updatedAt').sort({ _id: 1 }).limit(26).lean();
      const latest = await Profile.findOne({ userId }).select('revision').lean();
      if (snapshot(current) !== snapshot(sources) || latest?.revision !== profile?.revision) {
        return res.status(409).json({ message: 'Your originals or profile changed. Please run again.' });
      }
      const reordered = sort && JSON.stringify([draft.skills.slice(0, original.skills.length),
        draft.project.slice(addProject ? 1 : 0).map(p => p.name)]) !==
        JSON.stringify([original.skills, original.project.map(p => p.name)]);
      await draft.save();
      return res.status(201).json({ ranking, comparison, fill, reordered, shortened,
        changes: changes.map(item => ({ claim: item.claim, sources: item.sources })),
        pending: suggestions.filter(item => !item.verified).length,
        saved: { _id: draft._id, title, updatedAt: draft.updatedAt } });
    }
    return res.status(422).json({ message: 'Could not confirm a stable score. Review the original manually.' });
  } catch (error) {
    if (error instanceof MatcherError) return res.status(error.status).json({ message: error.message });
    if (error instanceof Error && 'code' in error && error.code === 11000) {
      return res.status(409).json({ message: 'Already saved in another request. Run again to open it.' });
    }
    throw error;
  }
}
