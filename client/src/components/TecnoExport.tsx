import { isAxiosError } from 'axios'
import { useEffect, useState } from 'react'
import type { Resume } from '../types'
import { useSelector } from '../app/hooks'
import api from '../configs/api'
import { errorMessage } from '../utils/errorMessage'
import './documents.css'

interface Output { preview: string; pdf: string; tex: string; fill: number }

export default function TecnoExport({ resume }: { resume: Resume }) {
  const { token } = useSelector(state => state.auth)
  const [active, setActive] = useState(resume.template === 'tecnoai')
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState<{ key: string; preview?: string; pdf?: string; tex?: string; fill?: number; error?: string }>()
  const { personal_info: info, skills, professional_summary, project, achievements, education, experience } = resume
  const key = JSON.stringify({ skills, professional_summary, project, achievements, education, experience,
    personal_info: { ...info, image: undefined } })
  const current = result?.key === key ? result : undefined

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const urls: string[] = []
    function url(blob: Blob) {
      const value = URL.createObjectURL(blob)
      urls.push(value)
      return value
    }
    let attempts = 0
    let timer = window.setTimeout(render, 750)
    async function render() {
      try {
        const { data } = await api.post<Output>('/api/documents/render', { resume: JSON.parse(key) },
          { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal, timeout: 55000 })
        if (controller.signal.aborted) return
        const pdf = url(new Blob([Uint8Array.from(atob(data.pdf), c => c.charCodeAt(0))], { type: 'application/pdf' }))
        const tex = url(new Blob([data.tex], { type: 'text/plain;charset=utf-8' }))
        setResult({ key, pdf, tex, preview: data.preview, fill: data.fill })
      } catch (err) {
        if (controller.signal.aborted) return
        if (isAxiosError(err) && err.response?.status === 429 && attempts < 4) {
          timer = window.setTimeout(render, 1000 * ++attempts)
          return
        }
        setResult({ key, error: errorMessage(err) })
      }
    }
    return () => {
      window.clearTimeout(timer)
      controller.abort()
      urls.forEach(value => URL.revokeObjectURL(value))
    }
  }, [active, key, token, retry])

  return <section className="tecno-export" aria-label="TecnoAI LaTeX export">
    <div className="doc-actions">
      <button type="button" aria-expanded={active} onClick={() => { setResult(undefined); setActive(!active) }}>
        {active ? 'Close TecnoAI preview' : 'Preview TecnoAI PDF'}
      </button>
      <span>Local LaTeX · A4 · 10 pt</span>
    </div>
    {active && <>
      {!current && <p role="status">Checking page fit and PDF links…</p>}
      {current?.error && <div role="alert">{current.error} <button type="button"
        onClick={() => { setResult(undefined); setRetry(retry + 1) }}>Retry</button></div>}
      {current?.pdf && <>
        <div className="doc-actions">
          <strong>1 page · {current.fill}% filled</strong>
          <a href={current.pdf} download="resume.pdf">Download PDF</a>
          <a href={current.tex} download="resume.tex">Download LaTeX</a>
        </div>
        {current.fill !== undefined && current.fill < 93 && <p>Add relevant verified detail if available. Extra space remains.</p>}
        <img title="TecnoAI PDF" alt="One-page TecnoAI resume preview" src={'data:image/png;base64,' + current.preview} />
      </>}
    </>}
  </section>
}
