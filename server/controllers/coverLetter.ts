import type { StoredResume } from '../types/http.js';

function terms(value: string) {
  return new Set(value.toLowerCase().match(/[a-z0-9][a-z0-9+#.-]*/g)?.map(s => s.replace(/\.$/, ''))
    .filter(s => s.length > 1 && !['with', 'the', 'and', 'to', 'of', 'on', 'for', 'in', 'our', 'is', 'at', 'from', 'as', 'that', 'this',
      'an', 'or', 'by', 'their', 'using', 'through', 'have', 'such', 'which', 'are', 'you', 'into'].includes(s)));
}

function relevantSkills(groups: string[], job: Set<string>) {
  const matched = new Map<string, string>();
  for (const group of groups) {
    const skills = group.replace(/^[^:]{1,55}:\s*/, '').split(/[,;|](?![^()]*\))/);
    for (const raw of skills) {
      const label = raw.trim().replace(/\s*\([^()]*\)$/, '').trim();
      const tokens = terms(label);
      if (label.length <= 48 && tokens.size && [...tokens].every(token => job.has(token))) {
        matched.set(label.toLowerCase(), label);
      }
    }
  }
  return [...matched.values()].slice(0, 4);
}

export function composeLetter(resume: StoredResume, company: string, role: string, description: string) {
  const name = resume.personal_info?.full_name?.trim();
  if (!name) return;
  const job = terms(description + ' ' + role);
  const overlap = (text: string) => [...terms(text)].filter(term => job.has(term)).length;
  const skills = relevantSkills(resume.skills, job);
  const examples = [
    ...resume.project.map(row => ({ kind: 'project', label: row.name, description: row.description })),
    ...resume.experience.map(row => ({ kind: 'experience', label: row.company || row.position, description: row.description })),
  ].flatMap(row => (row.description || '').split('\n').map(line => ({
    source: row.label || 'Resume', kind: row.kind, text: line.trim().replace(/^[•-]\s*/, ''),
  }))).filter(row => row.text && overlap(row.text) && !/^(?:[\w+#. -]+,\s*){3,}/.test(row.text))
    .sort((a, b) => overlap(b.text) - overlap(a.text));
  const selected = examples.filter((row, i) => examples.findIndex(other => other.source === row.source) === i).slice(0, 2);
  if (!selected.length && !skills.length) return;
  const focus = skills.length ? ' I’m especially interested in applying my experience with ' +
    new Intl.ListFormat('en').format(skills) + ' in this role.' : '';
  const paragraphs = [
    'Dear ' + company + ' Hiring Team,',
    'I’m applying for the ' + role + ' position at ' + company + '.' + focus,
    ...selected.map(row => {
      const sentence = row.text.replace(/^(?:I\s+)?([A-Z])(?=[a-z])/, (_, first: string) => first.toLowerCase());
      const action = /^(built|implemented|created|designed|led|maintained|developed|deployed|engineered|reduced|improved|managed|architected|automated|integrated|optimized|delivered|wrote|tested|analyzed)\b/i.test(sentence);
      const detail = action ? 'I ' + sentence : row.text;
      const context = row.kind === 'project' ? 'On ' : 'At ';
      const prefix = row.source === 'Resume' ? '' : context + row.source + ', ';
      const start = action ? prefix + detail : (prefix ? row.source + ' — ' : '') + detail;
      return start + (/[.!?]$/.test(detail) ? '' : '.');
    }),
    'I would welcome the opportunity to discuss how I could contribute to your team at ' + company + '. Thank you for your consideration.',
    'Sincerely,\n' + name,
  ];
  return { text: paragraphs.join('\n\n'), sources: selected, skills };
}
