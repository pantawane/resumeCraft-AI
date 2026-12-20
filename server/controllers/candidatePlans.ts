import type { Suggestion } from './optimizer.js';

type Layout = 'full' | 'concise' | 'focused' | 'original';

export function candidatePlans(verified: Suggestion[], projectCount: number) {
  const plans: { changes: Suggestion[]; layout: Layout }[] = [];
  if (verified.length) {
    plans.push({ changes: verified, layout: 'full' });
    const projects = verified.filter(item => item.field === 'project');
    if (projects.length) {
      plans.push({ changes: verified, layout: 'concise' }, { changes: verified, layout: 'focused' });
      if (projects.length < verified.length) plans.push({ changes: projects, layout: 'concise' });
      const extra = projects.filter(item => item.target === projectCount);
      if (extra.length && extra.length < verified.length) plans.push({ changes: extra, layout: 'full' });
    }
  }
  plans.push({ changes: [], layout: 'full' }, { changes: [], layout: 'original' });
  return plans;
}

// A technology list can be omitted from a project without dropping its work examples.
// Keep the original wording, project attribution and links of every retained example.
function stackLine(line: string) {
  const terms = line.split(',');
  return terms.length >= 4 && terms.every(term => term.trim().split(/\s+/).length <= 3)
    && !/[.!?]$/.test(line);
}

// Only remove a parenthetical count if the approved bullet repeats the exact
// count and unit and refers to the same preceding subject in this project.
export function removeRepeatedCount(before: string, approved: string) {
  return before.replace(/([\p{L}-]+ [\p{L}-]+) \((\d[\d,]* [\p{L}-]+(?: [\p{L}-]+)?)\)/gu,
    (whole, subject: string, count: string) => {
      const text = approved.toLowerCase();
      const phrase = count.toLowerCase();
      const start = text.indexOf(' ' + phrase);
      if (start < 0 || !text.slice(0, start).includes(subject.toLowerCase())) return whole;
      const end = start + 1 + phrase.length;
      return end === text.length || /[.,;:]/.test(text[end]) ? subject : whole;
    });
}

export function projectLines(before: string, addition: string, layout: Layout, weights: Map<string, number>) {
  const lines = before.split('\n').filter(line => line.trim());
  if (layout === 'full' || layout === 'original') return [before, addition].filter(Boolean).join('\n');
  const examples = lines.length > 1 && stackLine(lines[0]) ? lines.slice(1) : lines;
  const keep = layout === 'focused' ? Math.max(1, 2 - Number(!!addition)) : examples.length;
  const ranked = [...examples].sort((a, b) => (weights.get(b) ?? 0) - (weights.get(a) ?? 0));
  return [addition, ...ranked.slice(0, keep)].filter(Boolean).join('\n');
}
