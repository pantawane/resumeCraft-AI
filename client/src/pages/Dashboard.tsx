import { useWorkspace } from '../app/workspace'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, BriefcaseBusiness, CalendarDays, Check, FileText, Files, Pencil, Plus, Trash2, Upload, Users } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../configs/api'
import { useSelector } from '../app/hooks'
import { Empty, Modal, Panel } from '../components/WorkspaceUI'
import type { Job, ResumeListItem } from '../types'
import { errorMessage } from '../utils/errorMessage'
import pdfToText from '../utils/pdfToText'

type Action = 'create' | 'rename' | 'upload' | 'delete'
const labels = { create: 'Create Resume', rename: 'Rename resume', upload: 'Upload Resume', delete: 'Delete resume' }
const date = (iso: string) => new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })

export default function Dashboard() {
  const { user, token } = useSelector(state => state.auth)
  const location = useLocation()
  const pathname = location.pathname.replace(/\/+$/, '')
  const [params, setParams] = useSearchParams()
  const overview = pathname === '/app' || pathname === '/app/'
  const library = pathname === '/app/resumes' || pathname === '/app/editor'
  const query = params.get('q') ?? ''
  const [resumes, setResumes] = useState<ResumeListItem[]>()
  const [jobs, setJobs] = useState<Pick<Job, '_id' | 'company' | 'position' | 'status' | 'createdAt'>[]>()
  const [failed, setFailed] = useState(false)
  const { setJob } = useWorkspace()
  const [prompt, setPrompt] = useState('')
  const isUrl = /^https?:\/\/\S+$/i.test(prompt.trim())
  const [selected, setSelected] = useState('')
  const [dialog, setDialog] = useState<{ action: Action; item?: ResumeListItem }>()
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    const controller = new AbortController()
    const config = { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal }
    function fail(error: unknown) {
      if (!controller.signal.aborted) {
        toast.error(errorMessage(error))
        setFailed(true)
      }
    }
    api.get<{ resumes: ResumeListItem[] }>('/api/users/resumes', config)
      .then(({ data }) => setResumes(data.resumes.slice().sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))))
      .catch(fail)
    if (overview) api.get<{ jobs: NonNullable<typeof jobs> }>('/api/jobs/all?summary=true', config)
      .then(({ data }) => setJobs(data.jobs.slice().sort((a,b) => b.createdAt.localeCompare(a.createdAt))))
      .catch(fail)
    return () => controller.abort()
  }, [token, overview])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dialog || busy) return
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    const { action, item } = dialog
    if (action !== 'delete' && !title) return toast.error('Enter a title')
    const config = { headers: { Authorization: 'Bearer ' + token } }
    setBusy(true)
    try {
      if (action === 'create') {
        const { data } = await api.post<{ resume: ResumeListItem }>('/api/resumes/create', { title }, config)
        navigate('/app/builder/' + data.resume._id)
      } else if (action === 'upload') {
        const file = form.get('pdf')
        if (!(file instanceof File)) throw new Error('Select a PDF')
        const resumeText = await pdfToText(file)
        const { data } = await api.post<{ resumeId: string }>('/api/ai/upload-resume', { title, resumeText }, config)
        navigate('/app/builder/' + data.resumeId)
      } else if (item && action === 'rename') {
        await api.put<{ message: string }>('/api/resumes/update', { resumeId: item._id, resumeData: { title } }, config)
        setResumes(old => old?.map(row => row._id === item._id ? { ...row, title } : row))
      } else if (item && action === 'delete') {
        await api.delete<{ message: string }>('/api/resumes/delete/' + item._id, config)
        setResumes(old => old?.filter(row => row._id !== item._id))
        if (item._id === selected) setSelected('')
      }
      setDialog(undefined)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const results = resumes?.filter(item => item.title.toLowerCase().includes(query.trim().toLowerCase()))
  const time = new Date()
  const greeting = time.getHours() < 12 ? 'morning' : time.getHours() < 18 ? 'afternoon' : 'evening'
  const stats = [
    ['Applications', jobs?.length, BriefcaseBusiness],
    ['Interviews', jobs?.filter(job => job.status === 'interview').length, Users],
    ['Offers', jobs?.filter(job => job.status === 'offer').length, Check],
    ['Resumes', resumes?.length, Files],
  ] as const
  const actions = <div className="rc-actions">
    <button className="rc-button" onClick={() => setDialog({ action: 'upload' })}><Upload />Upload Existing</button>
    <button className="rc-button primary" onClick={() => setDialog({ action: 'create' })}><Plus />Create Resume</button>
  </div>

  return <div className="rc-page">
    <div className="rc-between rc-heading"><div>
      <h1>{overview ? 'Good ' + greeting + ', ' + user?.name.split(' ')[0] : library ? pathname === '/app/editor' ? 'Resume editor' : 'My resumes' : 'New application'}</h1>
      <p>{overview ? 'Here’s where your job search stands today.' : library ? 'Open a resume to edit, share or download it.' : 'Start with the job description and a resume.'}</p>
    </div>{overview ? <span className="rc-date"><CalendarDays />{date(time.toISOString())}</span> : actions}</div>
    {failed && <p role="alert">Some data could not be loaded. <button className="rc-link" onClick={() => window.location.reload()}>Retry</button></p>}
    {!library && <section className="rc-hero">
      <div className="rc-compose">
        <h2>Check your resume against a job</h2>
        <div className="rc-paper">
          <textarea aria-label="Job description" placeholder="Paste a job description or a job URL…" value={prompt} onChange={e => setPrompt(e.target.value)} />
          <div className="rc-between">
            {isUrl ? <p>Links open a tracker draft. Use job text for matching.</p> : resumes?.length === 0 ? <button className="rc-link" onClick={() => setDialog({ action: 'create' })}><Plus />Create a resume</button> :
              <select aria-label="Choose resume" value={selected} onChange={e => setSelected(e.target.value)}>
                <option value="">Choose resume</option>
                {resumes?.map(item => <option key={item._id} value={item._id}>{item.title}</option>)}
              </select>}
            <button className="rc-button primary" onClick={() => {
              if (!prompt.trim()) return toast.error('Paste the job description first')
              if (isUrl) {
                if (!URL.canParse(prompt.trim())) return toast.error('Enter a valid job URL')
                setJob({ selected: '', prompt: prompt.trim() })
                navigate('/app/job-tracker')
                return
              }
              if (!selected) return toast.error('Select a resume first')
              setJob({ prompt, selected })
              navigate('/app/ats-score')
            }}>{isUrl ? 'Track job' : 'Review match'} <ArrowRight /></button>
          </div>
        </div>
      </div>
      <div className="rc-art" aria-hidden="true"><div><i /><i /><i /><i /><i /><i /></div><span><Check /></span></div>
    </section>}
    {overview && <>
      <div className="rc-stats">{stats.map(([label, count, Icon]) => <Link key={label} to={label === 'Resumes' ? '/app/resumes' : '/app/job-tracker'}>
        <span><Icon /></span><div><p>{label}</p><strong>{count ?? '—'}</strong></div>
      </Link>)}</div>
      <Panel title="Recent applications" action={<Link className="rc-link" to="/app/job-tracker">Job tracker <ArrowRight /></Link>}>
        {jobs?.length ? jobs.slice(0, 4).map(job => <Link className="rc-row" key={job._id} to="/app/job-tracker">
          <b className="rc-letter">{job.company[0]}</b><div><strong>{job.position}</strong><p>{job.company}</p></div>
          <time>{date(job.createdAt)}</time><span className={'rc-pill ' + job.status}>{job.status}</span>
        </Link>) : <Empty>{jobs ? <>No applications yet. <Link className="rc-link" to="/app/job-tracker">Track your first job</Link></> : failed ? 'Applications unavailable' : 'Loading applications…'}</Empty>}
      </Panel>
    </>}
    {library && <input aria-label="Filter resumes" placeholder="Filter by title" value={query} onChange={e => setParams({ q: e.target.value }, { replace: true })} />}
    <Panel title={library ? 'Resume library' : 'Recent resumes'} action={!library && <Link className="rc-link" to="/app/resumes">View all <ArrowRight /></Link>}>
      {results?.length ? results.slice(0, library ? undefined : 3).map(item => <div className="rc-row" key={item._id}>
        <FileText /><Link to={'/app/builder/' + item._id}><strong>{item.title}</strong><p>Updated {date(item.updatedAt)}</p></Link>
        <button className="rc-icon" aria-label={'Rename ' + item.title} onClick={() => setDialog({ action: 'rename', item })}><Pencil /></button>
        <button className="rc-icon" aria-label={'Delete ' + item.title} onClick={() => setDialog({ action: 'delete', item })}><Trash2 /></button>
      </div>) : <Empty>{resumes ? query ? 'No matching resumes.' : 'Create your first resume or upload an existing PDF.' : failed ? 'Resumes unavailable' : 'Loading resumes…'}</Empty>}
      {overview && actions}
    </Panel>
    {dialog && <Modal title={labels[dialog.action]} close={() => { if (!busy) setDialog(undefined) }}>
      <form onSubmit={submit}>
        {dialog.action === 'delete' ? <p>Delete “{dialog.item?.title}”? This cannot be undone.</p> :
          <label>Resume title<input name="title" required maxLength={150} defaultValue={dialog.item?.title} placeholder="Enter resume title" /></label>}
        {dialog.action === 'upload' && <><input aria-label="Resume PDF" id="resume-input" name="pdf" type="file" accept="application/pdf" required />
          <p>Uses the configured AI provider. For local PDF extraction, use Master Profile.</p></>}
        <button className="rc-button primary" disabled={busy}>{busy ? 'Working…' : labels[dialog.action]}</button>
      </form>
    </Modal>}
  </div>
}
