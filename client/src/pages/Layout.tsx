import type { Account } from '../types'
import type { WorkspaceDrafts } from '../app/workspace'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BriefcaseBusiness, CirclePlus, FileCheck2, Files, FileText, LayoutDashboard, LogOut,
  Mail, Menu, Moon, PanelLeft, Search, Settings2, Sun, UserRound, X } from 'lucide-react'
import { useDispatch, useSelector } from '../app/hooks'
import { logout } from '../app/features/authSlice'
import Loader from '../components/Loader'
import { Modal } from '../components/WorkspaceUI'
import Login from './Login'
import '@fontsource-variable/inter/index.css'
import '../workspace.css'

const links = [
  ['Overview', '/app', LayoutDashboard],
  ['Master Profile', '/app/profile', UserRound],
  ['My Resumes', '/app/resumes', Files],
  ['ATS Reports', '/app/ats-score', FileCheck2],
  ['Resume Editor', '/app/editor', FileText],
  ['Job Tracker', '/app/job-tracker', BriefcaseBusiness],
  ['Cover Letters', '/app/cover-letter', Mail],
] as const

export default function Layout() {
  const { user, loading } = useSelector(state => state.auth)
  if (loading) return <Loader />
  if (!user) return <Login />
  return <Workspace key={user._id} user={user} />
}

function Workspace({ user }: { user: Account }) {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [dark, setDark] = useState(() => localStorage.getItem('rc.theme') === 'dark')
  const [compact, setCompact] = useState(() => localStorage.getItem('rc.compact') === 'true')
  const [drawer, setDrawer] = useState(false)
  const [settings, setSettings] = useState(false)
  const [profile, setProfile] = useState<WorkspaceDrafts['profile']>()
  const [savingProfile, setSavingProfile] = useState(false)
  const [application, setApplication] = useState<WorkspaceDrafts['application']>()
  const [job, setJob] = useState<WorkspaceDrafts['job']>()
  const [query, setQuery] = useState('')
  const title = links.find(([, url]) => url === pathname)?.[0] ??
    (pathname.includes('/builder/') ? 'Resume Editor' : pathname.split('/').pop()?.replaceAll('-', ' '))

  useEffect(() => {
    localStorage.setItem('rc.theme', dark ? 'dark' : 'light')
    localStorage.setItem('rc.compact', String(compact))
  }, [dark, compact])
  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      if (event.key === 'Escape') setDrawer(false)
      if ((event.ctrlKey || event.metaKey) && event.key === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault()
        document.querySelector<HTMLInputElement>('#rc-search')?.focus()
      }
    }
    window.addEventListener('keydown', shortcuts)
    return () => window.removeEventListener('keydown', shortcuts)
  }, [])

  useEffect(() => {
    if (!profile) return
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [profile])

  const leave = () => {
    if (savingProfile) {
      window.alert('Please wait for your profile to finish saving.')
      return
    }
    if (profile && !window.confirm('Discard unsaved profile changes and log out?')) return
    setProfile(undefined)
    setApplication(undefined)
    setJob(undefined)
    setSettings(false)
    dispatch(logout())
    navigate('/')
  }
  const nav = <>
    <div className="rc-brand"><Link to="/app" aria-label="ResumeCraft AI"><span className="rc-logo"><FileCheck2 /></span><b>ResumeCraft <em>AI</em></b></Link>
      <button className="rc-icon rc-mobile" aria-label="Close navigation" onClick={() => setDrawer(false)}><X /></button>
    </div>
    <Link className="rc-button primary" title="New application" to="/app/new"><CirclePlus /><span>New application</span></Link>
    <nav aria-label="Workspace">
      {links.map(([label, url, Icon], index) => <div key={url}>
        {index === 1 && <small>Workspace</small>}
        {index === 5 && <small>Applications</small>}
        <NavLink to={url} end title={label} aria-label={label}><Icon /><span>{label}</span></NavLink>
      </div>)}
    </nav>
    <div className="rc-bottom">
      <button onClick={() => setSettings(true)} title="Settings" aria-label="Settings"><Settings2 /><span>Settings</span></button>
      <button onClick={leave} title="Logout" aria-label="Logout"><LogOut /><span>Logout</span></button>
    </div>
  </>
  return <div className={'rc-shell' + (compact ? ' compact' : '')} data-theme={dark ? 'dark' : 'light'}>
    <a href="#workspace" className="rc-skip">Skip to content</a>
    <aside className="rc-side">{nav}</aside>
    {drawer && <Modal title="Navigation" close={() => setDrawer(false)}>
      <div className="rc-drawer" onClick={event => {
        if ((event.target as Element).closest('a,button')) setDrawer(false)
      }}>{nav}</div>
    </Modal>}
    <div className="rc-main">
      <header className="rc-top">
        <button className="rc-icon rc-desktop" aria-label="Toggle sidebar" aria-pressed={compact} onClick={() => setCompact(!compact)}><PanelLeft /></button>
        <button className="rc-icon rc-mobile" aria-label="Open navigation" onClick={() => setDrawer(true)}><Menu /></button>
        <strong>{title}</strong>
        <form className="rc-search" role="search" onSubmit={event => {
          event.preventDefault()
          navigate('/app/resumes?q=' + encodeURIComponent(query.trim()))
          setQuery('')
        }}><Search /><input id="rc-search" aria-label="Search resumes" placeholder="Search resumes" value={query} onChange={event => setQuery(event.target.value)} /><kbd>Ctrl K</kbd></form>
        <button className="rc-icon" aria-label={dark ? 'Use light mode' : 'Use dark mode'} onClick={() => setDark(!dark)}>{dark ? <Sun /> : <Moon />}</button>
        <button className="rc-avatar" aria-label="Account preferences" onClick={() => setSettings(true)}>{user.name.slice(0, 1).toUpperCase()}</button>
      </header>
      <main id="workspace" tabIndex={-1}><Outlet key={user._id + pathname} context={{ profile, setProfile, savingProfile, setSavingProfile, job, setJob, application, setApplication } satisfies WorkspaceDrafts} /></main>
    </div>
    {settings && <Modal title="Preferences" close={() => setSettings(false)}>
      <p><strong>{user.name}</strong><br/>{user.email}</p>
      <label><input type="checkbox" checked={dark} onChange={() => setDark(!dark)} /> Dark appearance</label>
      <label><input type="checkbox" checked={compact} onChange={() => setCompact(!compact)} /> Compact desktop navigation</label>
      <button className="rc-button" onClick={leave}>Logout</button>
    </Modal>}
  </div>
}
