import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

// Load the parser only on import. Vite bundles its matching worker with the app.
export default async function pdfToText(file: File | null, preserveLines = false, linkRows?: Map<string, string[]>) {
  if (!file) throw new Error('Select a PDF first.')
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist')
  GlobalWorkerOptions.workerSrc = workerUrl
  const task = getDocument({ data: await file.arrayBuffer(), isEvalSupported: false })
  try {
    const document = await task.promise
    if (preserveLines && document.numPages > 10) throw new Error('More than 10 pages')
    const pages = []
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number)
      const { items } = await page.getTextContent()
      if (linkRows) {
        // Match web annotations by their PDF row, never by global link order.
        const links = (await page.getAnnotations()).filter(link =>
          typeof link.url === 'string' && /^https?:\/\//i.test(link.url) && link.url.length <= 2048)
          .sort((a, b) => a.rect[0] - b.rect[0])
        let line = ''
        let baseline = 0
        for (const item of items) {
          if (!('str' in item)) continue
          if (!line.trim()) baseline = item.transform[5]
          line += ' ' + item.str
          if (!item.hasEOL) continue
          const row = links.filter(link => link.rect[1] <= baseline && baseline <= link.rect[3])
          if (row.length && row.length <= 3) {
            linkRows.set(line.normalize('NFKC').trim().replace(/\s+/g, ' '), row.map(link => link.url))
          }
          line = ''
        }
      }
      const parts = items.map(item => {
        if (!('str' in item)) return ''
        return item.str + (preserveLines && item.hasEOL ? '\n' : ' ')
      })
      pages.push(parts.join('').trim())
      page.cleanup()
    }
    const text = pages.join('\n').trim()
    if (!text) throw new Error('This PDF has no readable text. Use a text-based PDF.')
    return text
  } finally {
    await task.destroy()
  }
}
