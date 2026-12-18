import type { Account } from './types'
import { errorMessage } from './utils/errorMessage'
import { useEffect } from 'react'
import { Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import Layout from './pages/Layout'
import CoverLetter from "./pages/CoverLetter";
import ATSScore from "./pages/ATSScore";
import TemplateGenerator from "./pages/TemplateGenerator";
import InterviewPrep from "./pages/InterviewPrep";
import BulletSuggestions from "./pages/BulletSuggestions";
import LinkedInImport from "./pages/LinkedInImport";
import JobTracker from "./pages/JobTracker";
import MasterProfile from './pages/MasterProfile'
import Dashboard from './pages/Dashboard'
import ResumeBuilder from './pages/ResumeBuilder'
import Preview from './pages/Preview'
import { useDispatch } from './app/hooks'
import api from './configs/api'
import { login, setLoading } from './app/features/authSlice'
import {Toaster} from 'react-hot-toast'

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
    </>
  )
}

export default App
