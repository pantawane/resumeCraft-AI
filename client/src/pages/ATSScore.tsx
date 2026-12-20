import { useEffect, useState } from 'react'
import { ArrowRight, Check, ChevronRight, CircleAlert, FileSearch, Scale, ListOrdered, Activity, WandSparkles } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useWorkspace } from '../app/workspace'
import { useSelector } from '../app/hooks'
import { Panel } from '../components/WorkspaceUI'
import api from '../configs/api'
import type { ResumeListItem } from '../types'
import { errorMessage } from '../utils/errorMessage'
import Optimizer from '../components/Optimizer'
import './matching.css'

const modes = [
  ['automatic', 'One-click tailoring', WandSparkles],
  ['health', 'Resume health', Activity],
  ['match', 'Job match', FileSearch],
  ['rank', 'Rank resumes', ListOrdered],
  ['compare', 'Before and after', Scale],
] as const
type Mode = typeof modes[number][0]

interface Report {
  id: string
  title: string
  score: number | null
  quality: number
  reason: string
  recommendation: string
  matched: string[]
  missing: string[]
  preferredMatched: string[]
  preferredMissing: string[]
  advice: string[]
  eligibility: string[]
  factors: { label: string; score: number | null; reason: string; weight: number }[]
  evidence: { text: string; skills: string[] }[]
  responsibilities: { task: string; text: string; similarity: number }[]
}

interface Result {
  mode: Mode
  asOf: string
  version: string
  model: string
  delta: number | null
  reports: Report[]
  warnings: string[]
  tasks: string[]
}

interface AutomaticResult {
  ranking: Result
  saved: ResumeListItem
  reused?: boolean
  comparison?: Result
  changes?: { claim: string; sources: string[] }[]
  reordered?: boolean
  shortened?: string[]
  pending?: number
  fill?: number
}

function Tags({ label, items, missing = false }: { label: string; items: string[]; missing?: boolean }) {
  if (!items.length) return null
  return <div className="match-tags"><strong>{label}</strong>
    {items.map(item => <span key={item} className={'rc-pill ' + (missing ? 'gap' : 'offer')}>{item}</span>)}
  </div>
}

function Details({ item, health }: { item: Report; health: boolean }) {
  const active = item.factors.reduce((total, factor) => total + (factor.score === null ? 0 : factor.weight), 0)
  return <Panel title={item.title} action={<Link className="rc-link" to={'/app/builder/' + item.id}>Edit resume <ChevronRight /></Link>}>
    <div className="match-details">
      <div className="match-total">
        <strong>{item.score === null ? '—' : item.score + '/100'}</strong>
        <div><p>{health ? 'Structured resume health' : 'Estimated ResumeCraft match'}</p><h2>{item.recommendation}</h2></div>
      </div>
      {item.reason && <p role="status">{item.reason}</p>}
      {item.eligibility.length > 0 && <section className="match-warning">
        <strong><CircleAlert size={16} /> Eligibility checks</strong>
        <ul>{item.eligibility.map((line, i) => <li key={i}>{line}</li>)}</ul>
      </section>}
      {!!active && <>
        <div><h2>Score breakdown</h2><p>{health ? 'Each structured field has equal weight.' :
          'Each row shows its score and base weight. Unavailable categories are omitted. Active weights total ' + active + ' out of 100.'}</p></div>
        {item.factors.map(factor => <div key={factor.label} className="match-factor">
          <div className="rc-between"><strong>{factor.label}</strong>
            <span>{factor.score === null ? 'Not scored' : factor.score + '/100'}{!health && ' · ' + factor.weight + '%'}</span>
          </div>
          {factor.score !== null && <progress aria-label={factor.label} value={factor.score} max={100} />}
          <p>{factor.reason}</p>
        </div>)}
        <p>Quality checks use saved fields. PDF layout and reading order are untested.</p>
        <Tags label="Required · found" items={item.matched} />
        <Tags label="Required · evidence missing" items={item.missing} missing />
        <Tags label="Preferred · found" items={item.preferredMatched} />
        <Tags label="Preferred · evidence missing" items={item.preferredMissing} missing />
        {item.evidence.length > 0 && <section><h2>Projects and work evidence</h2>
          {item.evidence.map((row, i) => <article key={i}><strong>{row.skills.join(' · ')}</strong><p>{row.text}</p></article>)}
        </section>}
        {item.responsibilities.length > 0 && <section><h2>Responsibility alignment</h2>
          {item.responsibilities.map((row, i) => <article key={i}><strong>{row.task}</strong>
            <p>Closest example · {row.similarity.toFixed(3)} cosine similarity</p>{row.text}</article>)}
        </section>}
        {item.advice.length > 0 && <section><h2>Suggested next steps</h2><ul>{item.advice.map(line => <li key={line}>{line}</li>)}</ul></section>}
      </>}
    </div>
  </Panel>
}

export default function ATSScore() {
  const { job, setJob, setApplication } = useWorkspace()
  const { token } = useSelector(state => state.auth)
  const [params] = useSearchParams()
  const [mode, setMode] = useState<Mode>(job?.selected ? 'match' :
    params.get('mode') === 'automatic' ? 'automatic' : 'health')
  const [description, setDescription] = useState(job?.prompt ?? '')
  const [resumes, setResumes] = useState<ResumeListItem[]>()
  const [ids, setIds] = useState<string[]>(job?.selected ? [job.selected] : [])
  const [result, setResult] = useState<Result>()
  const [automatic, setAutomatic] = useState<AutomaticResult>()
  const [optimizing, setOptimizing] = useState(false)
  const [selected, setSelected] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (job) setJob(undefined) }, [job, setJob])
  useEffect(() => {
    const controller = new AbortController()
    api.get<{ resumes: ResumeListItem[] }>('/api/users/resumes', {
      headers: { Authorization: 'Bearer ' + token }, signal: controller.signal,
    }).then(({ data }) => setResumes(data.resumes)).catch(err => {
      if (!controller.signal.aborted) setError(errorMessage(err))
    })
    return () => controller.abort()
  }, [token])

  function reset() {
    setOptimizing(false)
    setAutomatic(undefined)
    setResult(undefined)
    setError('')
    setSelected(0)
  }

  async function tailor() {
    reset()
    if (!description.trim()) return setError('Paste the job description to continue.')
    setLoading(true)
    try {
      const { data } = await api.post<AutomaticResult>('/api/optimizer/automatic', { description },
        { headers: { Authorization: 'Bearer ' + token }, timeout: 240000 })
      setAutomatic(data)
      setResult(data.ranking)
      setResumes(list => [data.saved, ...(list ?? []).filter(row => row._id !== data.saved._id)])
    } catch (err) {
      const message = errorMessage(err)
      setError(message === 'Route not found'
        ? 'This API is running an older build. Keep your session open until you have your login details, then restart the local API.'
        : message)
    } finally {
      setLoading(false)
    }
  }

  async function analyze() {
    if (mode === 'automatic') return tailor()
    reset()
    if (!ids[0] || (mode === 'compare' && !ids[1]) || (mode === 'rank' && ids.length < 2)) {
      return setError(mode === 'rank' || mode === 'compare' ? 'Select at least two distinct resumes.' : 'Select a resume.')
    }
    if (mode !== 'health' && !description.trim()) return setError('Paste the job description to continue.')
    setLoading(true)
    try {
      const { data } = await api.post<Result>('/api/matching/analyze', {
        mode, resumeIds: ids, description: mode === 'health' ? '' : description,
      }, { headers: { Authorization: 'Bearer ' + token }, timeout: 65000 })
      setResult(data)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const picker = (index: number, label: string) => <label>{label}
    <select value={ids[index] ?? ''} onChange={event => {
      reset()
      const next = [...ids]
      next[index] = event.target.value
      setIds(next)
    }}>
      <option value="">Choose a resume</option>
      {resumes?.map(row => <option key={row._id} value={row._id} disabled={ids[1-index] === row._id}>{row.title}</option>)}
    </select>
  </label>

  const current = result?.reports[selected]
  if (optimizing && current) return <Optimizer resumeId={current.id} description={description}
    close={() => setOptimizing(false)} onSaved={row => setResumes(list => [row, ...(list ?? [])])} />

  return <div className="rc-page match-page">
    <div className="rc-heading"><h1>Resume analysis</h1><p>Local estimates based on your saved resume. Employers use their own screening criteria.</p></div>
    {error && <div role="alert" className="match-warning">{error}</div>}
    {!resumes ? !error && <p role="status">Loading resumes…</p> : !resumes.length ?
      <Link to="/app/resumes" className="rc-button">Create a resume to get started</Link> :
      <fieldset className="rc-panel match-controls" disabled={loading}>
        <div className="rc-actions">{modes.map(([id, label, Icon]) => <button key={id} className="rc-button"
          aria-pressed={mode === id} onClick={() => {
            if (mode === id) return
            reset()
            setMode(id)
            setIds(id === 'rank' ? resumes.slice(0,25).map(row => row._id) : ids.slice(0,1))
          }}><Icon />{label}</button>)}</div>
        {mode === 'automatic' ? <p>Rank up to 25 originals, prioritize relevant projects and skills, then save a private one-page TecnoAI copy. Only verified Master Profile additions are eligible. Earlier versions stay out of the ranking.</p> : mode === 'rank' ? <div>
          <div className="rc-between"><strong>Selected {ids.length} of 25 maximum</strong>
            <button className="rc-link" onClick={() => { reset(); setIds(ids.length ? [] : resumes.slice(0,25).map(row => row._id)) }}>{ids.length ? 'Clear selection' : 'Select first 25'}</button>
          </div>
          <div className="match-list">{resumes.map(row => <label key={row._id}>
            <input type="checkbox" checked={ids.includes(row._id)} disabled={ids.length === 25 && !ids.includes(row._id)}
              onChange={e => { reset(); setIds(e.target.checked ? [...ids,row._id] : ids.filter(id => id !== row._id)) }} /> {row.title}
          </label>)}</div>
        </div> : <div className="match-pickers">{picker(0, mode === 'compare' ? 'Before' : 'Resume')}{mode === 'compare' && picker(1, 'After')}</div>}
        {mode === 'compare' && <button type="button" className="rc-link" disabled={!ids[0] || !ids[1]}
          onClick={() => { reset(); setIds([ids[1], ids[0]]) }}>Swap versions</button>}
        {mode !== 'health' && <label>Job description<textarea rows={5} maxLength={20000} placeholder="Paste qualifications and responsibilities"
          value={description} onChange={e => { reset(); setDescription(e.target.value) }} /></label>}
        <div className="rc-between"><p>No generative AI calls. Check extracted skills and eligibility manually.</p>
          <button className="rc-button primary" onClick={analyze}>{mode === 'automatic'
            ? loading ? 'Ranking and checking PDF…' : 'Rank, tailor & save'
            : loading ? 'Analyzing…' : 'Analyze resumes'} <ArrowRight /></button></div>
      </fieldset>}
    {automatic && <Panel title={automatic.reused ? 'Existing version found' : 'Private TecnoAI version saved'}>
      <div className="match-details">
        <p role="status">{automatic.ranking.reports.length} originals ranked · Best match {automatic.ranking.reports[0].title}
          {automatic.comparison && <strong> · {automatic.comparison.reports[0].score ?? '—'} → {automatic.comparison.reports[1].score ?? '—'}/100</strong>}
          {automatic.fill !== undefined && <strong> · One page · {automatic.fill}% filled</strong>}</p>
        {automatic.reused && <p>Your edits were preserved. Open the saved version to check its current PDF layout.</p>}
        {automatic.comparison && <details><summary>Compare score factors</summary>
          {automatic.comparison.reports[1].factors.map(factor => {
            const prior = automatic.comparison?.reports[0].factors.find(row => row.label === factor.label)
            return <p key={factor.label}>{factor.label} · {prior?.score ?? '—'} → {factor.score ?? '—'}</p>
          })}
        </details>}
        {!!automatic.shortened?.length && <p>Revised project descriptions in this copy · {automatic.shortened.join(', ')}. Review the PDF before applying.</p>}
        {automatic.reordered && <p>Prioritized job-relevant skill groups and projects.</p>}
        {!!automatic.changes?.length && <details><summary>{automatic.changes.length} verified additions or replacements</summary>
          <ul>{automatic.changes.map((row, i) => <li key={i}>{row.claim} · {row.sources.join(', ')}</li>)}</ul></details>}
        {!automatic.reused && !automatic.changes?.length && <p>{automatic.reordered ? 'Only ordering changed.' : 'Saved an unchanged copy.'} No verified additions passed all checks.</p>}
        {!!automatic.pending && <p>{automatic.pending} suggestions need review. <Link className="rc-link" to="/app/profile">Check Master Profile</Link></p>}
        <div className="rc-actions">
          <Link className="rc-button primary" to={'/app/builder/' + automatic.saved._id}>Edit TecnoAI version</Link>
          <Link className="rc-button" to="/app/cover-letter" onClick={() => setApplication({
            originalResumeId: automatic.ranking.reports[0].id, optimizedResumeId: automatic.saved._id,
            description, matchScore: automatic.comparison?.reports[1].score ?? null,
          })}>Prepare tailored application</Link>
        </div>
      </div>
    </Panel>}
    {result && <>
      <div className="rc-between"><p>Scoring v{result.version} · {result.model} · As of {result.asOf}</p>
        {result.delta !== null && <strong>Score change {result.delta > 0 ? '+' : ''}{result.delta} points</strong>}</div>
      {result.warnings.map(line => <p key={line}>{line}</p>)}
      {result.tasks.length > 0 && <details><summary>Extracted responsibilities ({result.tasks.length})</summary><ul>{result.tasks.map((line,i) => <li key={i}>{line}</li>)}</ul></details>}
      {result.reports.length > 1 && <Panel title={mode === 'rank' || mode === 'automatic' ? 'Ranked by estimated match' : 'Version comparison'}>
        {result.reports.map((row,i) => <button key={row.id} className="rc-row match-choice" aria-pressed={selected === i} onClick={() => setSelected(i)}>
          {selected === i && <Check />}<div><strong>{mode === 'compare' ? i ? 'After' : 'Before' : i+1}. {row.title}</strong>
          <p>{row.reason || row.recommendation}</p></div>
          <strong>{row.score === null ? 'Unscored' : row.score + '/100'}</strong>
        </button>)}
      </Panel>}
      {mode !== 'health' && mode !== 'automatic' && current?.score != null && <div className="rc-actions">
        <button className="rc-button primary" onClick={() => setOptimizing(true)}>Optimize with evidence</button>
        <Link className="rc-button" to="/app/cover-letter" onClick={() => setApplication({
          originalResumeId: current.id, matchScore: current.score, description,
        })}>Prepare application</Link>
        <span>Review changes to {current.title} before saving a private copy.</span>
      </div>}
      <Details item={result.reports[selected]} health={mode === 'health'} />
    </>}
  </div>
}
