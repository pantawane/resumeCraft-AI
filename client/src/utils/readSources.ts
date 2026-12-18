import pdfToText from './pdfToText'
import { extractClaims, type Claim } from './evidence'

export async function readSources(files: File[], progress: (count: number) => void, signal: AbortSignal) {
  if (files.length > 30) throw new Error('Select up to 30 PDF files at a time.')
  const entries: Claim[] = []
  const skipped: string[] = []
  for (const [index, file] of files.entries()) {
    signal.throwIfAborted()
    progress(index + 1)
    try {
      if (!/\.pdf$/i.test(file.name) || file.size > 8 * 1024 * 1024) throw new Error('Unsupported file')
      const text = await pdfToText(file, true)
      signal.throwIfAborted()
      if (text.replace(/\s/g, '').length < 100) throw new Error('Too little text')
      const claims = extractClaims(text, file.name)
      if (claims.some(item => item.text.length > 2000)) throw new Error('Text cannot be split into lines')
      entries.push(...claims)
    } catch (error) {
      signal.throwIfAborted()
      skipped.push(file.name + ' — ' + (error instanceof Error ? error.message : 'Unreadable file'))
    }
  }
  return { entries, skipped }
}
