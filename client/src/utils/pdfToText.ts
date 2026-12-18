import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

// Load the parser only on import. Vite bundles its matching worker with the app.
export default async function pdfToText(file: File | null, preserveLines = false) {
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
