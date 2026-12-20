export interface Evidence {
  text: string;
  category: string;
  status: string;
  sources: string[];
  layout?: { source: string; order: number; group?: string; links?: string[] | null }[] | null;
}

const dateRange = /\s+((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+)?(?:19|20)\d{2})\s*[-–—]\s*((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+)?(?:19|20)\d{2}|present|current)$/i;

function contact(lines: string[]) {
  const text = lines.join(' ').replace(/[[\]]/g, '');
  const url = (pattern: RegExp) => {
    const value = text.match(pattern)?.[0];
    return value ? 'https://' + value : '';
  };
  return {
    full_name: lines.find(line => /^[\p{L}][\p{L} .’'-]{1,80}$/u.test(line)) ?? '',
    email: text.match(/[\w.+-]+@[\w.-]+\.\w+/)?.[0] ?? '',
    phone: text.match(/\+?\d[\d ()-]{7,}\d/)?.[0] ?? '',
    linkedin: url(/(?:www\.)?linkedin\.com\/in\/[^\s|]+/i),
    website: url(/(?:www\.)?github\.com\/[^\s|]+/i),
    coding_profile: url(/(?:www\.)?(?:leetcode\.com|codeforces\.com|hackerrank\.com)\/[^\s|]+/i),
  };
}

function projects(rows: { text: string; links?: string[] | null }[]) {
  const result: { name: string; type: string; description: string; repository?: string;
    tests_url?: string; demo?: string }[] = [];
  for (const { text, links } of rows) {
    const heading = text.match(/^(.{1,100}?)\s+[—–]\s+(.+?)\s+((?:(?:Playwright )?Tests\s*[|—–]\s*)?(?:Live Demo\s*[|—–]\s*)?(?:GitHub|Repository|Source Code))$/i);
    if (heading) {
      const labels = heading[3];
      const tests = /Tests/i.test(labels);
      const demo = /Live Demo/i.test(labels);
      const urls = links?.length === 1 + Number(tests) + Number(demo) ? links : [];
      result.push({ name: heading[1], type: heading[2], description: '',
        tests_url: tests ? urls[0] : undefined, demo: demo ? urls.at(-2) : undefined,
        repository: urls.at(-1) });
      continue;
    }
    const project = result.find(row => text.startsWith(row.name + ': ')) ?? result.at(-1);
    if (!project) {
      result.push({ name: text, type: '', description: '' });
      continue;
    }
    const detail = text.startsWith(project.name + ': ') ? text.slice(project.name.length + 2) : text;
    project.description = [project.description, detail].filter(Boolean).join('\n');
  }
  return result;
}

function month(value = '') {
  const match = value.match(/^([a-z]{3,9})\s+(\d{4})$/i);
  if (!match) return value;
  const index = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']
    .indexOf(match[1].slice(0, 3).toLowerCase());
  return index < 0 ? value : match[2] + '-' + String(index + 1).padStart(2, '0');
}

function experience(lines: string[]) {
  const result: { position: string; company: string; start_date: string; end_date: string;
    is_current: boolean; description: string }[] = [];
  for (const text of lines) {
    const dates = text.match(dateRange);
    const last = result.at(-1);
    if (dates || !last) {
      const title = text.replace(dateRange, '');
      const [position, company = ''] = title.split(/\s+[—–]\s+/, 2);
      const current = /present|current/i.test(dates?.[2] ?? '');
      result.push({ position, company, start_date: month(dates?.[1]), is_current: current,
        end_date: current ? '' : month(dates?.[2]), description: '' });
    } else if (!last.company && !last.description && text.length < 90 && !/[.!?]$/.test(text)) {
      last.company = text;
    } else {
      last.description = [last.description, text].filter(Boolean).join('\n');
    }
  }
  return result;
}

function education(lines: string[]) {
  if (!lines.length) return [];
  const [first, ...rest] = lines;
  const [degree, institution] = first.replace(dateRange, '').split(/\s+[—–]\s+/, 2);
  return [{ degree, institution: [institution, ...rest].filter(Boolean).join(' '),
    graduation_date: first.match(dateRange)?.[0].trim() ?? '' }];
}

export function buildDraft(claims: Evidence[], source: string) {
  // Deduplication changes the global order. Restore the order within this PDF.
  const rows = claims.filter(c => c.status !== 'excluded' && c.sources.includes(source))
    .map(c => ({ ...c, ...c.layout?.find(row => row.source === source) }))
    .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity));
  const section = (...categories: string[]) => rows.filter(row => categories.includes(row.category)).map(row => row.text);
  if (!rows.some(row => !['Personal details', 'Other'].includes(row.category))) return;
  const groups = new Map<string, string[]>();
  for (const row of rows.filter(item => item.category === 'Technical skills')) {
    const label = row.group || '';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)?.push(row.text);
  }
  return {
    title: source.replace(/\.pdf$/i, '').trim() || 'Imported resume',
    personal_info: contact(section('Personal details')),
    professional_summary: section('Professional summaries').join(' '),
    skills: [...groups].flatMap(([label, skills]) => label ? [label + ': ' + skills.join(', ')] : skills),
    project: projects(rows.filter(row => row.category === 'Projects')),
    education: education(section('Education')),
    experience: experience(section('Experience', 'Internships')),
    achievements: section('Achievements', 'Certifications').map(description => ({ description })),
  };
}
