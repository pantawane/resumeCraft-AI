import { useWorkspace } from '../app/workspace'
import { useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useSelector } from '../app/hooks'
import api from '../configs/api'
import type { ResumeListItem } from '../types'
import { Panel } from '../components/WorkspaceUI'
import { copyText } from '../utils/copyText'
import { errorMessage } from '../utils/errorMessage'
import '../components/documents.css'

interface Letter {
  text: string
  sources: { source: string; text: string }[]
  skills: string[]
}

export default function CoverLetter() {
  const { token } = useSelector(state => state.auth)
  const [resumes, setResumes] = useState<ResumeListItem[]>([])
  const { application, setApplication } = useWorkspace()
  const [source] = useState(application)
  const navigate = useNavigate()
  const selected = source?.optimizedResumeId ?? source?.originalResumeId
  const [form, setForm] = useState({
    resumeId: selected ?? '', company: '', role: '', description: source?.description ?? '',
  })
  useEffect(() => { if (source) setApplication(undefined) }, [source, setApplication])
  const [letter, setLetter] = useState<Letter>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    api.get<{ resumes: ResumeListItem[] }>('/api/users/resumes', {
      headers: { Authorization: 'Bearer ' + token }, signal: controller.signal,
    }).then(({ data }) => setResumes(data.resumes)).catch(err => {
      if (!controller.signal.aborted) setError(errorMessage(err))
    })
    return () => controller.abort()
  }, [token])

  function change(key: keyof typeof form, value: string) {
    setForm({ ...form, [key]: value })
    setLetter(undefined)
    setError('')
  }

  async function generate(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post<Letter>('/api/documents/letter', form,
        { headers: { Authorization: 'Bearer ' + token } })
      setLetter(data)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function track() {
    const sameResume = form.resumeId === selected
    setApplication({
      originalResumeId: sameResume ? source?.originalResumeId : form.resumeId,
      optimizedResumeId: sameResume ? source?.optimizedResumeId : undefined,
      matchScore: sameResume && form.description === source?.description ? source.matchScore : null,
      company: form.company, position: form.role, description: form.description,
      coverLetter: letter?.text ?? '', status: 'prepared',
    })
    navigate('/app/job-tracker')
  }

  function download(text: string) {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    link.download = 'cover-letter.txt'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  return <div className="rc-page">
    <div className="rc-heading"><h1>Cover letters</h1>
      <p>Choose a saved version. The job description helps select examples from that resume.</p></div>
    {error && <p role="alert">{error}</p>}
    <div className="letter-grid">
      <Panel title="Application details">
        <form onSubmit={generate}>
          <fieldset disabled={busy} className="letter-fields">
            <label>Resume version<select required value={form.resumeId} onChange={e => change('resumeId', e.target.value)}>
              <option value="">Select a saved resume</option>
              {resumes.map(row => <option value={row._id} key={row._id}>{row.title}</option>)}
            </select></label>
            <label>Company<input required maxLength={150} value={form.company} onChange={e => change('company', e.target.value)} /></label>
            <label>Role<input required maxLength={150} value={form.role} onChange={e => change('role', e.target.value)} /></label>
            <label>Job description<textarea rows={8} required maxLength={20000} value={form.description}
              onChange={e => change('description', e.target.value)} /></label>
            <button className="rc-button primary" type="submit">{busy ? 'Drafting…' : 'Draft cover letter'}</button>
            <button type="button" className="rc-button" disabled={!form.resumeId} onClick={track}>Review in tracker</button>
          </fieldset>
        </form>
      </Panel>
      <Panel title="Your draft">
        <div className="letter-fields">
          {!letter ? <p>Relevant projects, experience and skills will appear here for review.</p> : <>
            <textarea maxLength={20000} aria-label="Edit cover letter" rows={18} value={letter.text}
              onChange={event => setLetter({ ...letter, text: event.target.value })} />
            <div className="rc-actions">
              <button className="rc-button" onClick={() => void copyText(letter.text)}>Copy</button>
              <button className="rc-button primary" onClick={() => download(letter.text)}>Download text</button>
            </div>
            <details><summary>Original resume evidence</summary>
              <p>{letter.skills.join(', ')}</p>
              {letter.sources.map(row => <p key={row.source}><strong>{row.source}</strong> · {row.text}</p>)}
            </details>
          </>}
        </div>
      </Panel>
    </div>
  </div>
}
