import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

// Load the parser only on import. Vite bundles its matching worker with the app.
export default async function pdfToText(file: File | null) {
  if (!file) throw new Error('Select a PDF first.')
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist')
  GlobalWorkerOptions.workerSrc = workerUrl
  const task = getDocument({ data: await file.arrayBuffer(), isEvalSupported: false })
  try {
    const document = await task.promise
    const pages = []
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number)
      const { items } = await page.getTextContent()
      pages.push(items.map(item => 'str' in item ? item.str : '').join(' '))
      page.cleanup()
    }
    const text = pages.join('\n').trim()
    if (!text) throw new Error('This PDF has no readable text. Use a text-based PDF.')
    return text
  } finally {
    await task.destroy()
  }
}
