export const categories = ['Personal details', 'Education', 'Experience', 'Internships', 'Technical skills',
  'Projects', 'Certifications', 'Achievements', 'Professional summaries', 'Other'] as const
export type Category = typeof categories[number]
export interface SourceLayout {
  source: string
  order: number
  links?: string[]
  group?: string
}
export interface Claim {
  layout?: SourceLayout[]
  category: Category
  text: string
  sources: string[]
  status: 'pending' | 'verified' | 'excluded'
}
export interface Profile {
  imported?: string[]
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

const bullet = /^[•●▪◦–]\s*/
const projectTitle = /^(.{1,75}?)\s+[—–]\s+.+(?:GitHub|Live Demo|Source Code|Repository)\s*$/i

function skillList(text: string) {
  let depth = 0
  const parts = ['']
  for (const char of text.replace(/^[^:]{1,45}:\s*/, '')) {
    if (char === '(') depth++
    if (char === ')') depth = Math.max(0, depth - 1)
    if (!depth && /[,;|]/.test(char)) parts.push('')
    else parts[parts.length - 1] += char
  }
  return parts.map(part => part.trim()).filter(Boolean)
}

export function extractClaims(text: string, source: string, linkRows?: Map<string, string[]>): Claim[] {
  const entries: Claim[] = []
  let category: Category = 'Personal details'
  let pending = ''
  let project = ''
  let inBullet = false
  function add(value: string, group?: string) {
    if (!value) return
    const entry: Claim = { text: value, category, sources: [source], status: 'pending' }
    if (linkRows) {
      const links = category === 'Projects' ? linkRows.get(value) : undefined
      entry.layout = [{ source, order: entries.length, links, group }]
    }
    entries.push(entry)
  }
  function flush() {
    if (!pending) return
    if (category === 'Technical skills') {
      const group = pending.match(/^([^:]{1,45}):/)?.[1].trim()
      skillList(pending).forEach(skill => add(skill, group))
    } else if (category === 'Projects' && project && inBullet) add(project + ': ' + pending)
    else add(pending)
    pending = ''
    inBullet = false
  }
  for (const raw of text.normalize('NFKC').split('\n')) {
    const marked = bullet.test(raw.trim())
    const line = raw.trim().replace(bullet, '').replace(/\s+/g, ' ')
    if (!line) continue
    const heading = marked ? undefined : section(line)
    if (heading) {
      flush()
      category = heading
      project = ''
      continue
    }
    const title = category === 'Projects' && !marked && line.match(projectTitle)
    if (title) {
      flush()
      project = title[1].trim()
      add(line)
      continue
    }
    // Keep a wrapped line with its source statement, but never cross section or bullet boundaries.
    const skillsWrap = category === 'Technical skills' && !/^[^:]{1,45}:/.test(line) &&
      (/[,;|-]$/.test(pending) || pending.includes('(') && !pending.endsWith(')') || /[,;|]/.test(line))
    const continued = category === 'Professional summaries' || skillsWrap ||
      (inBullet && !/[.!?]$/.test(pending) && !/\s[—–]\s/.test(line))
    if (pending && !marked && continued) {
      pending += (pending.endsWith('-') ? '' : ' ') + line
      continue
    }
    flush()
    if (category === 'Personal details') line.split(/\s*\|\s*/).forEach(part => add(part))
    else {
      if (!marked && category === 'Projects' && /\s[—–]\s/.test(line)) project = ''
      pending = line
      inBullet = marked
    }
  }
  flush()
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
    const merged = { ...(previous ?? item), sources }
    if (item.layout) {
      const layout = new Map(previous?.layout?.map(row => [row.source, row]))
      for (const row of item.layout) layout.set(row.source, row)
      merged.layout = [...layout.values()]
    }
    map.set(key(item), merged)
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
