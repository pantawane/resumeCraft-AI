export const categories = ['Personal details', 'Education', 'Experience', 'Internships', 'Technical skills',
  'Projects', 'Certifications', 'Achievements', 'Professional summaries', 'Other'] as const
export type Category = typeof categories[number]
export interface Claim {
  category: Category
  text: string
  sources: string[]
  status: 'pending' | 'verified' | 'excluded'
}
export interface Profile {
  claims: Claim[]
  revision: number
}

const headings: [RegExp, Category][] = [
  [/education|academic background/i, 'Education'],
  [/internships?/i, 'Internships'],
  [/experience|employment history/i, 'Experience'],
  [/skills|technologies|tech stack/i, 'Technical skills'],
  [/projects/i, 'Projects'],
  [/certifi(cations?|cates?)/i, 'Certifications'],
  [/achievements?|awards?|honors/i, 'Achievements'],
  [/summary|objective|about me|profile/i, 'Professional summaries'],
]

function section(line: string) {
  if (line.length > 48 || /[.,@]/.test(line)) return
  const heading = line.replace(/[\s:]+$/, '')
  return headings.find(([pattern]) => {
    const match = heading.match(pattern)
    return match && heading.endsWith(match[0])
  })?.[1]
}

export function extractClaims(text: string, source: string): Claim[] {
  const entries: Claim[] = []
  let category: Category = 'Personal details'
  function add(value: string) {
    if (value) entries.push({ text: value, category, sources: [source], status: 'pending' })
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/^[•●▪◦–]\s*/, '').replace(/\s+/g, ' ')
    if (!line) continue
    const heading = /^[•●▪◦–]/.test(raw.trim()) ? undefined : section(line)
    if (heading) {
      category = heading
      continue
    }
    if (category === 'Technical skills') {
      line.replace(/^[^:]{1,45}:\s*/, '').split(/[,;|]/).forEach(skill => add(skill.trim()))
    } else if (category === 'Personal details') {
      line.split(/\s*\|\s*/).forEach(part => add(part.trim()))
    } else {
      add(line)
    }
  }
  return entries
}

function key(item: Claim) {
  return item.category + '/' + item.text.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase()
}

export function mergeClaims(current: Claim[], incoming: Claim[]) {
  const map = new Map(current.map(item => [key(item), item]))
  for (const item of incoming) {
    const previous = map.get(key(item))
    const sources = [...new Set([...(previous?.sources ?? []), ...item.sources])]
    if (sources.length > 100 || item.text.length > 2000) throw new Error('Entry exceeds 100 sources or 2,000 characters.')
    map.set(key(item), { ...(previous ?? item), sources })
  }
  if (map.size > 2000) throw new Error('Profile limit reached. Import fewer files or remove unused entries.')
  return [...map.values()]
}

// Flag competing contact details and near-identical statements with different numbers.
// Alternatives stay pending until the user explicitly resolves them.
export function conflicts(claims: Claim[]) {
  const groups = new Map<string, Map<string, Claim[]>>()
  for (const claim of claims) {
    if (claim.status === 'excluded') continue
    const normalized = claim.text.toLowerCase()
    const email = normalized.match(/[\w.+-]+@[\w.-]+\.\w+/)?.[0]
    const phone = normalized.match(/(?:\+?\d[\d ()-]{8,}\d)/)?.[0].replace(/\D/g, '')
    const contact = claim.category === 'Personal details'
    const identifiers: [string, string][] = []
    if (contact && email) identifiers.push(['email', email])
    if (contact && phone) identifiers.push(['phone', phone])
    if (!identifiers.length) {
      const group = normalized.length > 24 && /\d/.test(normalized) ? key(claim).replace(/\d+(?:\.\d+)?/g, '#') : ''
      if (group) identifiers.push([group, normalized])
    }
    for (const [group, id] of identifiers) {
      const variants = groups.get(group) ?? new Map<string, Claim[]>()
      variants.set(id, [...(variants.get(id) ?? []), claim])
      groups.set(group, variants)
    }
  }
  return new Set([...groups.values()].filter(group => group.size > 1).flatMap(group => [...group.values()].flat()))
}
