import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useWorkspace, type ApplicationDraft } from '../app/workspace'
import { useSelector } from '../app/hooks'
import { Empty, Modal, Panel } from '../components/WorkspaceUI'
import api from '../configs/api'
import type { Job, JobStatus } from '../types'
import { errorMessage } from '../utils/errorMessage'

const stages: JobStatus[] = ['saved', 'prepared', 'applied', 'assessment', 'interview', 'offer', 'rejected']
const options = stages.map(stage => <option key={stage} value={stage}>{stage[0].toUpperCase() + stage.slice(1)}</option>)
const fields = [
  ['company', 'Company', 150], ['position', 'Position', 150], ['location', 'Location', 300],
  ['salary', 'Salary', 150], ['jobUrl', 'Job URL', 2048],
] as const

type Editor = { id?: string; draft: ApplicationDraft }

function ApplicationForm({ editor, busy, save }: {
  editor: Editor
  busy: boolean
  save: (draft: ApplicationDraft, id?: string) => void
}) {
  const [draft, setDraft] = useState(editor.draft)
  return <form onSubmit={event => {
    event.preventDefault()
    save(draft, editor.id)
  }}>
    <fieldset className="application-fields" disabled={busy}>
      <label>Stage<select value={draft.status ?? 'saved'}
        onChange={e => setDraft({ ...draft, status: e.target.value as JobStatus })}>{options}</select></label>
      {fields.map(([key, label, max]) => <label key={key}>{label}
        <input type={key === 'jobUrl' ? 'url' : 'text'} maxLength={max} required={key === 'company' || key === 'position'}
          value={draft[key] ?? ''} onChange={e => setDraft({ ...draft, [key]: e.target.value })} />
      </label>)}
      <label>Job description<textarea rows={4} maxLength={20000} value={draft.description ?? ''}
        onChange={e => setDraft({ ...draft, description: e.target.value, matchScore: null })} /></label>
      {draft.matchScore != null && <p>Recorded match {draft.matchScore}/100 · Editing the description clears this estimate.</p>}
      <label>Cover letter<textarea rows={5} maxLength={20000} value={draft.coverLetter ?? ''}
        onChange={e => setDraft({ ...draft, coverLetter: e.target.value })} /></label>
      <label>Interview notes<textarea rows={3} maxLength={10000} value={draft.notes ?? ''}
        onChange={e => setDraft({ ...draft, notes: e.target.value })} /></label>
      <button className="rc-button primary">{busy ? 'Saving…' : 'Save application'}</button>
    </fieldset>
  </form>
}

export default function JobTracker() {
  const { token } = useSelector(state => state.auth)
  const { job, setJob, application, setApplication } = useWorkspace()
  const [editor, setEditor] = useState<Editor | undefined>(() => {
    if (application) return { draft: application }
    if (job && !job.selected) return { draft: { status: 'saved', jobUrl: job.prompt } }
  })
  const [attempt, setAttempt] = useState(0)
  const [jobs, setJobs] = useState<Job[]>()
  const [filter, setFilter] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const headers = { Authorization: 'Bearer ' + token }

  useEffect(() => {
    setJob(undefined)
    setApplication(undefined)
  }, [setJob, setApplication])

  useEffect(() => {
    const controller = new AbortController()
    api.get<{ jobs: Job[] }>('/api/jobs/all', {
      headers: { Authorization: 'Bearer ' + token }, signal: controller.signal,
    }).then(({ data }) => setJobs(data.jobs)).catch(err => {
      if (!controller.signal.aborted) setError(errorMessage(err))
    })
    return () => controller.abort()
  }, [token, attempt])

  async function save(draft: ApplicationDraft, id?: string) {
    setBusy(true)
    setError('')
    try {
      const { data } = id
        ? await api.put<{ job: Job }>('/api/jobs/update', { ...draft, jobId: id }, { headers })
        : await api.post<{ job: Job }>('/api/jobs/add', draft, { headers })
      setJobs(list => id ? list?.map(row => row._id === id ? data.job : row) : [data.job, ...(list ?? [])])
      if (filter && data.job.status !== filter) setFilter('')
      setEditor(undefined)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function remove(row: Job) {
    if (!window.confirm('Delete the application for ' + row.position + ' at ' + row.company + '?')) return
    setBusy(true)
    setError('')
    try {
      await api.delete('/api/jobs/delete/' + row._id, { headers })
      setJobs(list => list?.filter(item => item._id !== row._id))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const loading = error
    ? <button className="rc-link" onClick={() => { setError(''); setAttempt(n => n + 1) }}>Retry loading applications</button>
    : <p role="status">Loading applications…</p>
  const visible = jobs?.filter(row => !filter || row.status === filter)
  return <div className="rc-page">
    <div className="rc-heading"><h1>Job tracker</h1><p>Keep the job description, resume versions and interview notes together.</p></div>
    {error && !editor && <p role="alert">{error}</p>}
    <Panel title="Applications" action={<button className="rc-button primary" disabled={busy || !jobs}
      onClick={() => { setError(''); setEditor({ draft: { status: 'saved' } }) }}>Add application</button>}>
      <div className="rc-filters">
        <select aria-label="Filter by stage" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">All stages</option>{stages.map(stage => <option key={stage} value={stage}>
            {stage} ({jobs?.filter(row => row.status === stage).length ?? 0})
          </option>)}
        </select>
      </div>
      {!visible?.length && <Empty>{jobs ? 'No applications in this view.' : editor ? null : loading}</Empty>}
      {visible?.map(row => <article className="rc-row rc-entry application-row" key={row._id}>
        <div><strong>{row.position}</strong><p>{[row.company, row.location, row.salary].filter(Boolean).join(' · ')}</p>
          {row.appliedDate && <p>Applied {new Date(row.appliedDate).toLocaleDateString()}</p>}
          <div className="rc-actions">
            {/^https?:\/\//i.test(row.jobUrl) && <a className="rc-link" href={row.jobUrl} target="_blank" rel="noreferrer">Posting</a>}
            {row.originalResumeId && <Link className="rc-link" to={'/app/builder/' + row.originalResumeId}>Original</Link>}
            {row.optimizedResumeId && <Link className="rc-link" to={'/app/builder/' + row.optimizedResumeId}>Optimized</Link>}
          </div>
        </div>
        {row.matchScore != null && <span className="rc-pill">Match {row.matchScore}/100</span>}
        <select aria-label={'Stage for ' + row.company} value={row.status} disabled={busy}
          onChange={e => save({ __v: row.__v, status: e.target.value as JobStatus }, row._id)}>{options}</select>
        <button className="rc-link" disabled={busy} onClick={() => {
          setError('')
          setEditor({ id: row._id, draft: row })
        }}>Details</button>
        <button className="rc-link" disabled={busy} onClick={() => remove(row)}>Delete</button>
      </article>)}
    </Panel>
    {editor && <Modal title={editor.id ? 'Application details' : 'New application'}
      close={() => { if (!busy) { setEditor(undefined); if (jobs) setError('') } }}>
      {error && <p role="alert">{error}</p>}
      {jobs ? <ApplicationForm editor={editor} busy={busy} save={save} /> : loading}
    </Modal>}
  </div>
}
