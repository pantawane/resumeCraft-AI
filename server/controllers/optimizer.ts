import type { StoredResume } from '../types/http.js';

export interface Claim {
  category: string;
  text: string;
  sources: string[];
  status: string;
}

export interface Hit {
  index: number;
  matches: string[];
  rank: number;
}

type Field = 'skills' | 'professional_summary' | 'project' | 'experience' | 'review';
export interface Suggestion {
  id: number;
  category: string;
  claim: string;
  sources: string[];
  matches: string[];
  field: Field;
  target: number;
  before: string;
  value: string;
  verified: boolean;
  reason: string;
  projectFocus?: string;
}

const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const metricKey = (text: string) => normalize(text).replace(/\d+(?:[.,]\d+)?/g, '#');

// A bracketed focus marks a complete alternative description, never an appended bullet.
export function projectVariant(claim: Claim) {
  if (claim.category !== 'Projects') return;
  const match = /^([^:\n]+):\s*\[([^\]\n]{1,100})\]\s+([\s\S]+)$/.exec(claim.text.trim());
  if (!match || !match[2].trim() || !match[3].trim()) return;
  return { focus: match[2].trim(), detail: match[3].trim() };
}

// A project or employer name identifies the destination. It cannot substantiate a skill.
export function searchText(claim: Claim) {
  if (!['Projects', 'Experience', 'Internships'].includes(claim.category)) return claim.text;
  const variant = projectVariant(claim);
  if (variant) return variant.detail;
  const colon = claim.text.indexOf(':');
  return colon > 0 ? claim.text.slice(colon + 1).trim() : claim.text;
}

export function recommend(resume: StoredResume, claims: Claim[], hits: Hit[], useVariants = false) {
  const suggestions: Suggestion[] = [];
  const variants = new Map<string, Set<string>>();
  for (const claim of claims) {
    const key = metricKey(claim.text);
    if (!variants.has(key)) variants.set(key, new Set());
    variants.get(key)!.add(normalize(claim.text));
  }
  let summarySelected = false;
  const seen = new Set<string>();
  const covered = new Set<string>();
  // Prefer an approved duplicate over a pending import from another section.
  const ordered = [...hits].sort((a, b) =>
    Number(claims[b.index].status === 'verified') - Number(claims[a.index].status === 'verified'));
  for (const hit of ordered) {
    const claim = claims[hit.index];
    const variant = projectVariant(claim);
    if (variant && !useVariants) continue;
    const text = claim.text.trim();
    const item: Suggestion = {
      id: hit.index, category: claim.category, claim: text, sources: claim.sources,
      matches: hit.matches, field: 'review', target: -1, before: '', value: text,
      verified: false, reason: 'Check relevance and attribution in Master Profile.',
    };
    if (claim.category === 'Technical skills') {
      if (!hit.matches.length || resume.skills.some(group =>
        group.replace(/^[^:]{1,55}:\s*/, '').split(/[,;|](?![^()]*\))/).some(skill => normalize(skill) === normalize(text)))) continue;
      if (text.length <= 60 && !/[,;|\n]/.test(text)) item.field = 'skills';
    } else if (claim.category === 'Professional summaries') {
      item.before = resume.professional_summary;
      if (normalize(item.before) === normalize(text)) continue;
      if (!summarySelected && hit.matches.length) item.field = 'professional_summary';
    } else {
      // Only attach a bullet to an explicitly named, unambiguous entry.
      const field = claim.category === 'Projects' ? 'project' : 'experience';
      const entries = field === 'project' ? resume.project.map(p => p.name) : resume.experience.map(e => e.company);
      const colon = text.indexOf(':');
      const name = normalize(text.slice(0, colon));
      const matches = entries.flatMap((entry, i) => entry && normalize(entry) === name ? [i] : []);
      if (colon > 0 && matches.length === 1 && text.slice(colon + 1).trim()) {
        item.target = matches[0];
        item.before = resume[field][item.target].description || '';
        item.value = variant?.detail ?? text.slice(colon + 1).trim();
        if (variant) item.projectFocus = variant.focus;
        if (normalize(item.before).includes(normalize(item.value))) continue;
        // Relevant troubleshooting and operations work can lack a named technology.
        if (hit.matches.length || (variant && hit.rank >= 1)) item.field = field;
      } else {
        item.reason = 'Use an exact project or employer name followed by a colon and the verified bullet.';
      }
    }
    const conflict = variants.get(metricKey(text))!.size > 1 ||
      item.before.split('\n').some(line => metricKey(line) === metricKey(item.value) &&
        normalize(line) !== normalize(item.value));
    const conflictingLine = variant && item.value.split('\n').some(line =>
      item.before.split('\n').some(old => metricKey(old) === metricKey(line) && normalize(old) !== normalize(line)));
    if (conflict || conflictingLine) item.reason = 'Conflicting numbers. Resolve the discrepancy before applying.';
    else if (claim.status !== 'verified') item.reason = 'Confirm this entry in Master Profile first.';
    else if (item.field !== 'review') {
      // Keep the highest ranked example per destination. Multiple imports often
      // describe the same project in slightly different words.
      const keys = item.field === 'skills' ? hit.matches.map(skill => 'skill/' + skill)
        : [item.field + '/' + item.target];
      if (keys.every(key => covered.has(key))) continue;
      keys.forEach(key => covered.add(key));
      item.verified = true;
      item.reason = 'Verified in Master Profile';
      if (item.field === 'professional_summary') summarySelected = true;
    }
    const key = (item.category === 'Internships' ? 'Experience' : item.category) + '/' + normalize(text);
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push(item);
  }
  return suggestions.sort((a, b) => Number(b.verified) - Number(a.verified)).slice(0, 30);
}

export function applyVerified(draft: StoredResume, items: Suggestion[], ids: number[]) {
  const selected = items.filter(item => item.verified && ids.includes(item.id));
  if (selected.length !== ids.length) return false;
  for (const { field, target, value, projectFocus } of selected) {
    if (field === 'professional_summary') draft.professional_summary = value;
    else if (field === 'skills') draft.skills.push(value);
    else if (field === 'project' && projectFocus) {
      draft.project[target].type = projectFocus;
      draft.project[target].description = value;
    } else if (field === 'project' || field === 'experience') {
      const row = draft[field][target];
      row.description = [row.description, value].filter(Boolean).join('\n');
    }
  }
  return true;
}
