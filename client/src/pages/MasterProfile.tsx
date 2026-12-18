import { useWorkspace } from '../app/workspace'
import { useEffect, useRef, useState } from 'react'
import { Check, CircleAlert, FileUp, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { useSelector } from '../app/hooks'
import { Empty, Modal, Panel } from '../components/WorkspaceUI'
import api from '../configs/api'
import { categories, conflicts, mergeClaims, type Category, type Claim, type Profile } from '../utils/evidence'
import { readSources } from '../utils/readSources'
import { errorMessage } from '../utils/errorMessage'

export default function MasterProfile() {
  const { token } = useSelector(state => state.auth)
  const { profile: draft, setProfile: setDraft, savingProfile, setSavingProfile } = useWorkspace()
  const [saved, setSaved] = useState<Profile>()
  const profile = draft ?? saved
  const dirty = !!draft
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const busy = savingProfile ? 'Saving…' : progress
  const importTask = useRef<AbortController | null>(null)
  useEffect(() => () => importTask.current?.abort(), [])
  const [filter, setFilter] = useState('All')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [report, setReport] = useState('')
  const [editing, setEditing] = useState<{ claim?: Claim }>()
  const [page, setPage] = useState(0)

  useEffect(() => {
    if (draft || saved) return
    const controller = new AbortController()
    api.get<Profile>('/api/profile', { signal: controller.signal, headers: { Authorization: 'Bearer ' + token } })
      .then(({ data }) => setSaved(data))
      .catch(err => { if (!controller.signal.aborted) setError(errorMessage(err)) })
    return () => controller.abort()
  }, [token, draft, saved])

  const claims = profile?.claims ?? []
  const flagged = conflicts(claims)
  const sources = new Set(claims.flatMap(item => item.sources))
  const visible = claims.filter(item =>
    (!category || item.category === category) &&
    (filter === 'All' || (filter === 'Conflicts' ? flagged.has(item) : item.status === filter.toLowerCase())) &&
    [item.text, ...item.sources].some(value => value.toLowerCase().includes(query.toLowerCase())))
  const last = Math.max(0, Math.ceil(visible.length / 20) - 1)
  const current = Math.min(page, last)

  function update(items: Claim[]) {
    if (!profile) return
    setDraft({ ...profile, claims: items })
  }

  async function save() {
    if (busy || !draft) return
    setSavingProfile(true)
    try {
      const { data } = await api.put<Profile>('/api/profile', profile, { headers: { Authorization: 'Bearer ' + token } })
      setSaved(data)
      setDraft(undefined)
      setReport("")
      toast.success('Profile saved')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSavingProfile(false)
    }
  }

  async function importFiles(files: File[]) {
    if (!files.length || busy) return
    const controller = new AbortController()
    importTask.current = controller
    try {
      const { entries, skipped } = await readSources(
        files, count => setProgress('Reading PDF ' + count + ' of ' + files.length), controller.signal,
      )
      if (controller.signal.aborted) return
      const next = mergeClaims(claims, entries)
      const added = next.length - claims.length
      if (entries.length) update(next)
      setReport(added + ' new entries · ' + (entries.length - added) + ' duplicates combined · ' + skipped.length + ' skipped. ' + skipped.join(' · '))
      setPage(0)
      setFilter('All')
      setCategory('')
      setQuery('')
    } catch (err) {
      if (!controller.signal.aborted) toast.error(errorMessage(err))
    } finally {
      importTask.current = null
      setProgress('')
    }
  }

  function edit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = String(form.get('text')).trim()
    const source = String(form.get('source')).trim()
    const section = form.get('category') as Category
    if (!text || !source) return toast.error('Enter the statement and its source')
    const sources = editing?.claim ? [...new Set([...editing.claim.sources, 'Manual edit'])] : [source]
    const item: Claim = { text, category: section, sources, status: 'pending' }
    try {
      const existing = claims.filter(row => row !== editing?.claim)
      const next = mergeClaims(existing, [item])
      if (next.length === existing.length) return toast.error('This entry already exists in the selected section.')
      update(next)
      setEditing(undefined)
    } catch (err) { toast.error(errorMessage(err)) }
  }

  if (error) return <div className="rc-page" role="alert">{error} <button className="rc-link" onClick={() => window.location.reload()}>Retry</button></div>
  if (!profile) return <p className="rc-page" role="status">Loading profile…</p>
  return <div className="rc-page">
    <div className="rc-heading rc-between">
      <div><h1>Master Profile</h1><p>Keep your experience, skills and supporting sources together.</p></div>
      <div className="rc-actions">
        <button className="rc-button" disabled={!!busy} onClick={() => setEditing({})}><Plus />Add entry</button>
        <button className="rc-button primary" disabled={!dirty || !!busy} onClick={save}><Save />Save profile</button>
      </div>
    </div>
    <section className="rc-panel rc-import">
      <FileUp /><div><h2>Import resume PDFs</h2>
        <p>Select up to 30 text PDFs, 8 MB and 10 pages each. Extract ZIP files first.</p>
        <p>Files stay on this device. Saving sends entries and source names to your account.</p>
      </div>
      <button className="rc-button" disabled={!!busy} onClick={() => document.getElementById('sources')?.click()}>Select PDFs</button>
      <input id="sources" aria-label="Resume PDFs" hidden multiple type="file" accept="application/pdf" disabled={!!busy}
        onChange={e => { void importFiles(Array.from(e.target.files ?? [])); e.target.value = '' }} />
    </section>
    {(busy || report || dirty) && <div role="status">{busy || report} {dirty && <strong>Unsaved changes</strong>}</div>}
    <Panel title={'Evidence · ' + claims.length} action={<span>{sources.size} sources · {claims.filter(c => c.status === 'verified' && !flagged.has(c)).length} verified</span>}>
      <div className="rc-filters">
        <input aria-label="Search evidence" placeholder="Search entries or sources" value={query} onChange={e => { setQuery(e.target.value); setPage(0) }} />
        <select aria-label="Section" value={category} onChange={e => { setCategory(e.target.value); setPage(0) }}>
          <option value="">All sections</option>{categories.map(value => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Review status" value={filter} onChange={e => { setFilter(e.target.value); setPage(0) }}>
          {['All', 'Pending', 'Verified', 'Excluded', 'Conflicts'].map(value => <option key={value} value={value}>{value}{value === 'Conflicts' ? ' (' + flagged.size + ')' : ''}</option>)}
        </select>
      </div>
      {flagged.size > 0 && <p className="rc-notice"><CircleAlert />Check conflicting details. Edit or exclude the alternatives before verifying.</p>}
      {!visible.length && <Empty>{claims.length ? 'No entries match these filters.' : 'Import PDFs or add a statement to start your profile.'}</Empty>}
      <fieldset disabled={!!busy}>
        {visible.slice(current * 20, current * 20 + 20).map(item => <div key={item.category + '/' + item.text} className="rc-row rc-entry">
          <div><small>{item.category} {flagged.has(item) && '· Conflict'}</small>
            <div>{item.text}</div><p>{item.sources.join(' · ')}</p>
          </div>
          <select aria-label={'Status for ' + item.text} value={item.status}
            onChange={e => update(claims.map(row => row !== item ? row : { ...row, status: e.target.value as Claim['status'] }))}>
            <option value="pending">Pending</option>
            <option value="verified" disabled={flagged.has(item)}>Verified</option>
            <option value="excluded">Excluded</option>
          </select>
          <button className="rc-icon" aria-label={'Edit ' + item.text} onClick={() => setEditing({ claim: item })}><Pencil /></button>
          <button className="rc-icon" aria-label={'Remove ' + item.text} onClick={() => {
            if (window.confirm('Remove this entry and its source references?')) update(claims.filter(row => row !== item))
          }}><Trash2 /></button>
        </div>)}
      </fieldset>
      {last > 0 && <div className="rc-between rc-pages">
        <button disabled={!current} onClick={() => setPage(current - 1)}>Previous</button>
        Page {current + 1} of {last + 1}
        <button disabled={current === last} onClick={() => setPage(current + 1)}>Next</button>
      </div>}
    </Panel>
    {editing && <Modal title={editing.claim ? 'Edit entry' : 'Add entry'} close={() => setEditing(undefined)}>
      <form onSubmit={edit}>
        <label>Section<select name="category" defaultValue={editing.claim?.category ?? (category || 'Technical skills')}>{categories.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Statement<textarea name="text" rows={4} required maxLength={2000} defaultValue={editing.claim?.text} /></label>
        <label>Source<input name="source" required maxLength={260} readOnly={!!editing.claim} defaultValue={editing.claim?.sources[0] ?? 'Self-reported'} /></label>
        <button className="rc-button primary"><Check />Add to review</button>
      </form>
    </Modal>}
  </div>
}
