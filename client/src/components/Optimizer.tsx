import { useWorkspace } from '../app/workspace'
import TecnoExport from './TecnoExport'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from '../app/hooks'
import api from '../configs/api'
import type { Resume, ResumeListItem } from '../types'
import { errorMessage } from '../utils/errorMessage'
import ResumePreview from './ResumePreview'
import { Panel } from './WorkspaceUI'
import './optimizer.css'

interface Item {
  id: number
  category: string
  claim: string
  before: string
  value: string
  verified: boolean
  sources: string[]
  matches: string[]
  reason: string
}
interface Review {
  revision: string
  items: Item[]
  versions: ResumeListItem[]
  preview: Resume
  semantic: boolean
  limited: boolean
  comparison: { reports: {
    score: number | null
    matched: string[]
    missing: string[]
    preferredMissing: string[]
    eligibility: string[]
  }[] }
}
interface Props {
  resumeId: string
  description: string
  close: () => void
  onSaved: (row: ResumeListItem) => void
}
interface Choice { selected: number[]; rejected: number[] }
const empty: Choice = { selected: [], rejected: [] }

function request(token: string | null, resumeId: string, description: string,
  selected: number[], revision?: string, save = false, signal?: AbortSignal) {
  return api.post<Review>('/api/optimizer', { resumeId, description, selected, revision, save },
    { headers: { Authorization: 'Bearer ' + token }, timeout: 125000, signal })
}

export default function Optimizer({ resumeId, description, close, onSaved }: Props) {
  const { token } = useSelector(state => state.auth)
  const { setApplication } = useWorkspace()
  const [source, setSource] = useState(resumeId)
  const [review, setReview] = useState<Review>()
  const [history, setHistory] = useState<Choice[]>([empty])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const choice = history[history.length - 1]

  useEffect(() => {
    const controller = new AbortController()
    request(token, resumeId, description, [], undefined, false, controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted) setReview(data) })
      .catch(err => { if (!controller.signal.aborted) setError(errorMessage(err)) })
      .finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [token, resumeId, description])

  async function update(next: Choice, action: 'preview' | 'save' | 'undo' | 'restore' = 'preview', id = source) {
    setBusy(true)
    setError('')
    try {
      const { data } = await request(token, id, description, next.selected,
        action === 'restore' ? undefined : review?.revision, action === 'save')
      setReview(data)
      setSource(id)
      setSaved('')
      if (action === 'save') {
        setSaved(data.preview._id)
        const row = data.versions.find(v => v._id === data.preview._id)
        if (row) onSaved(row)
      } else if (action === 'restore') setHistory([empty])
      else if (action === 'undo') setHistory(history.slice(0, -1))
      else setHistory([...history, next])
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const ready = review?.items.filter(item => item.verified && !choice.rejected.includes(item.id)).map(item => item.id) ?? []
  const [before, after] = review?.comparison.reports ?? []
  return <div className="rc-page optimizer">
    <div className="rc-between"><button className="rc-link" disabled={busy} onClick={close}>Back to report</button>
      <Link className="rc-link" to="/app/profile">Review Master Profile</Link></div>
    <div className="rc-heading"><h1>Optimize with evidence</h1>
      <p>Only a new private copy is saved. Your source stays unchanged. Leaving discards unsaved choices.</p></div>
    {busy && <p role="status">Checking evidence and scoring the preview…</p>}
    {error && <p className="match-warning" role="alert">{error}</p>}
    {saved && <p role="status" className="rc-actions">Private copy saved. <Link className="rc-link" to={'/app/builder/' + saved}>Open saved resume</Link>{' '}
      <Link className="rc-button primary" to="/app/cover-letter" onClick={() => setApplication({
        originalResumeId: source, optimizedResumeId: saved, description, matchScore: after.score,
      })}>Prepare application</Link></p>}
    {review && <fieldset disabled={busy} className="opt-layout">
      <div className="rc-panel opt-tools rc-actions">
        <strong>Match {before.score ?? '—'} → {after.score ?? '—'}</strong>
        <button className="rc-button" disabled={history.length < 2}
          onClick={() => update(history[history.length - 2], 'undo')}>Undo</button>
        <button className="rc-button" disabled={ready.length === choice.selected.length}
          onClick={() => update({ ...choice, selected: ready })}>Apply all verified</button>
        <button className="rc-button primary" disabled={!choice.selected.length || !!saved}
          onClick={() => update(choice, 'save')}>Save private copy</button>
        <button className="rc-button" onClick={() => window.print()}>Print / Save PDF</button>
      </div>
      {before.score !== null && after.score !== null && after.score < before.score &&
        <p role="alert" className="match-warning opt-tools">The estimated match decreased. Review the previous wording or undo before saving.</p>}
      <aside>
        <Panel title="Requirements">
          <div className="opt-body">
            <p>{review.semantic ? 'Hybrid search · Local model' : 'Keyword and skill search'}</p>
            {review.limited && <p>Semantic ranking covers the top 128 candidates.</p>}
            {after.matched.map(tag => <p key={tag}>✓ {tag}</p>)}
            {[...after.missing, ...after.preferredMissing].map(tag => <p key={tag}>
              {review.items.some(i => !choice.rejected.includes(i.id) && i.matches.includes(tag))
                ? 'Review' : 'Missing'} · {tag}{after.preferredMissing.includes(tag) && ' (preferred)'}</p>)}
            {after.eligibility.map((line, i) => <p className="match-warning" key={i}>{line}</p>)}
          </div>
        </Panel>
        <Panel title="Version history">
          <div className="opt-body"><p>Restore a saved version as the starting point. This clears unsaved choices.</p>
            {review.versions.map(row => <button key={row._id} className="rc-link" disabled={row._id === source}
              onClick={() => update(empty, 'restore', row._id)}>
              {row._id === source ? 'Current' : 'Restore'} · {row.title}</button>)}
          </div>
        </Panel>
      </aside>
      <div className="opt-preview">
        <TecnoExport resume={review.preview} />
        <ResumePreview data={review.preview} template={review.preview.template} accentColor={review.preview.accent_color} />
      </div>
      <Panel title="Recommendations">
        {!review.items.length && <p className="opt-body">No new relevant claims. Add or verify evidence in Master Profile.</p>}
        {review.items.map(item => {
          const rejected = choice.rejected.includes(item.id)
          const applied = choice.selected.includes(item.id)
          return <article key={item.id} className="opt-body">
            <strong>{item.category} · {rejected ? 'Rejected' : applied ? 'Applied' : item.verified ? 'Verified' : 'Needs confirmation'}</strong>
            {item.before && <details><summary>Previous wording</summary>{item.before}</details>}
            <p>{item.claim}</p>
            <small>Source · {item.sources.join(', ')}</small>
            <small>{item.reason}</small>
            <div className="rc-actions">
              {item.verified && !rejected && !applied && <button className="rc-button"
                onClick={() => update({ ...choice, selected: [...choice.selected, item.id] })}>Apply</button>}
              <button className="rc-link" onClick={() => update({
                selected: choice.selected.filter(id => id !== item.id),
                rejected: rejected ? choice.rejected.filter(id => id !== item.id) : [...choice.rejected, item.id],
              })}>{rejected ? 'Reconsider' : 'Reject'}</button>
            </div>
          </article>
        })}
      </Panel>
    </fieldset>}
  </div>
}
