import type { Account } from './types'
import { errorMessage } from './utils/errorMessage'
import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import Layout from './pages/Layout'
import Dashboard from './pages/Dashboard'
import { useDispatch } from './app/hooks'
import api from './configs/api'
import { login, setLoading } from './app/features/authSlice'
import {Toaster} from 'react-hot-toast'

const TemplateGenerator = lazy(() => import('./pages/TemplateGenerator'))
const InterviewPrep = lazy(() => import('./pages/InterviewPrep'))
const BulletSuggestions = lazy(() => import('./pages/BulletSuggestions'))
const LinkedInImport = lazy(() => import('./pages/LinkedInImport'))
const MasterProfile = lazy(() => import('./pages/MasterProfile'))
const CoverLetter = lazy(() => import('./pages/CoverLetter'))
const ATSScore = lazy(() => import('./pages/ATSScore'))
const ResumeBuilder = lazy(() => import('./pages/ResumeBuilder'))
const JobTracker = lazy(() => import('./pages/JobTracker'))
const Preview = lazy(() => import('./pages/Preview'))
const App = () => {

  const dispatch = useDispatch()

  useEffect(() => {
    const getUserData = async () => {
      const token = localStorage.getItem('token')
      try {
        if(token){
          const {data} = await api.get<{ user: Account }>('/api/users/data', {headers: {Authorization: `Bearer ${token}`}})
            if(data.user){
              dispatch(login({token, user: data.user}))
            }
            dispatch(setLoading(false))
        }else{
          dispatch(setLoading(false))
        }
      } catch (error) {
         dispatch(setLoading(false))
         console.log(errorMessage(error))
      }
    }
    getUserData()
  }, [dispatch])
  return (
    <>
      <Toaster />
      <Suspense fallback={<p role="status">Loading workspace…</p>}>
        <Routes>
          <Route path="/" element={<Home />} />

          <Route path='app' element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="new" element={<Dashboard />} />
            <Route path="profile" element={<MasterProfile />} />
            <Route path="resumes" element={<Dashboard />} />
            <Route path="editor" element={<Dashboard />} />
            <Route path='builder/:resumeId' element={<ResumeBuilder />} />
            <Route path="cover-letter" element={<CoverLetter />} />
            <Route path="ats-score" element={<ATSScore />} />
            <Route path="template-generator" element={<TemplateGenerator />} />
            <Route path="interview-prep" element={<InterviewPrep />} />
            <Route path="bullet-suggestions" element={<BulletSuggestions />} />
            <Route path="linkedin-import" element={<LinkedInImport />} />
            <Route path="job-tracker" element={<JobTracker />} />
          </Route>

          <Route path="view/:resumeId" element={<Preview />} />

        </Routes>
      </Suspense>
    </>
  )
}

export default App
