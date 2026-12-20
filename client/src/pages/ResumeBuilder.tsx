import TecnoExport from '../components/TecnoExport'
import { errorMessage } from '../utils/errorMessage'
import type { Resume } from '../types'
import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeftIcon, Briefcase, ChevronLeft, ChevronRight, DownloadIcon, EyeIcon, EyeOffIcon, FileText, FolderIcon, GraduationCap, Share2Icon, Sparkles, User } from 'lucide-react';
import PersonalInfoForm from '../components/PersonalInfoForm';
import ResumePreview from '../components/ResumePreview';
import TemplateSelector from '../components/TemplateSelector';
import ColorPicker from '../components/ColorPicker';
import ProfessionalSummaryForm from '../components/ProfessionalSummaryForm';
import ExperienceForm from '../components/ExperienceForm';
import EducationForm from '../components/EducationForm';
import ProjectForm from '../components/ProjectForm';
import SkillsForm from '../components/SkillsForm';
import { useSelector } from '../app/hooks';
import api from '../configs/api';
import toast from 'react-hot-toast';

const ResumeBuilder = () => {
  const { resumeId } = useParams()
  if (!resumeId) return <Link to="/app">Back to dashboard</Link>
  return <ResumeEditor key={resumeId} resumeId={resumeId} />
}

const ResumeEditor = ({ resumeId }: { resumeId: string }) => {
  const {token} = useSelector(state => state.auth)

  const [resumeData, setResumeData] = useState<Resume | null>(null)
  const [writing, setWriting] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [activeSectionIndex, setActiveSectionIndex] = useState(0)
  const [removeBackground, setRemoveBackground] = useState(false);

  const sections = [
    { id: "personal", name: "Personal Info", icon: User },
    { id: "summary", name: "Summary", icon: FileText },
    { id: "experience", name: "Experience", icon: Briefcase },
    { id: "education", name: "Education", icon: GraduationCap },
    { id: "projects", name: "Projects", icon: FolderIcon },
    { id: "skills", name: "Skills", icon: Sparkles },
    { id: "achievements", name: "Achievements", icon: FileText },
  ]

  const activeSection = sections[activeSectionIndex];

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    api.get<{ resume: Resume }>('/api/resumes/get/' + resumeId, {
      headers: { Authorization: 'Bearer ' + token },
      signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return
      if (data.resume?._id !== resumeId) {
        setLoadError(true)
        return
      }
      setResumeData(data.resume)
      document.title = data.resume.title
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true)
    })
    return () => controller.abort()
  }, [resumeId, token])

  if (loadError) {
    return <div role="alert">Unable to load this resume. <Link to="/app">Back to dashboard</Link></div>
  }
  if (!resumeData) return <p role="status">Loading resume...</p>

  const patchResume = (patch: Partial<Resume>) => {
    setResumeData(current => current ? { ...current, ...patch } : current)
  }

  const changeResumeVisibility = async () => {
    setWriting(true)
    try {
      const formData = new FormData()
      formData.append("resumeId", resumeId)
      formData.append("resumeData", JSON.stringify({public: !resumeData.public}))

      const {data} = await api.put<{ resume: Resume; message: string }>('/api/resumes/update', formData, {headers: {
      Authorization: `Bearer ${token}`}})

      patchResume({ public: data.resume.public })
      toast.success(data.message)

    } catch (error) {
      toast.error(errorMessage(error, 'Could not change visibility'))
    } finally {
      setWriting(false)
    }
  }

  const handleShare = () =>{
    const frontendUrl = window.location.href.split('/app/')[0];
    const resumeUrl = frontendUrl + '/view/' + resumeId;

    if(navigator.share){
      navigator.share({url: resumeUrl, text: "My Resume", })
    }else{
      alert('Share not supported on this browser.')
    }
  }

  const downloadResume = ()=>{
    window.print();
  }

  const saveResume = async () => {
    setWriting(true)
    try {
      const updatedResumeData = structuredClone(resumeData);

      // remove image from updatedResumeData
      const image = resumeData.personal_info.image
      if (image instanceof File) {
        delete updatedResumeData.personal_info.image
      }

      const formData = new FormData()
      formData.append("resumeId", resumeId)
      formData.append("resumeData", JSON.stringify(updatedResumeData))
      formData.append("removeBackground", String(removeBackground));
      if (image instanceof File) formData.append("image", image)

      const {data} = await api.put<{ resume: Resume; message: string }>('/api/resumes/update', formData, {headers: {
        Authorization: `Bearer ${token}`}})

      if (!data.resume) {
        throw new Error('Resume not found after save')
      }
      // A response describes the snapshot sent, not edits made while waiting.
      setResumeData(current => {
        if (current === resumeData) return data.resume
        if (!current || !(image instanceof File) || current.personal_info.image !== image) return current
        return {
          ...current,
          personal_info: { ...current.personal_info, image: data.resume.personal_info.image },
        }
      })
      toast.success(data.message)
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save the resume'))
    } finally {
      setWriting(false)
    }
  }

  return (
    <div>

      <div className='max-w-7xl mx-auto px-4 py-6'>
        <Link to={'/app'} className='inline-flex gap-2 items-center text-slate-500
        hover:text-slate-700 transition-all'>
          <ArrowLeftIcon className='size-4'/> Back to Dashboard
        </Link>
      </div>

      <div className='max-w-7xl mx-auto px-4 pb-8'>
        <div className='grid lg:grid-cols-12 gap-8'>
          {/* Left Panel - Form */}
          <div className='relative lg:col-span-5 rounded-lg overflow-hidden'>
            <div className='bg-white rounded-lg shadow-sm border border-gray-200 p-6 pt-1'>
              {/* progress bar using activeSectionIndex */}
              <hr className='absolute top-0 left-0 right-0 border-2
              border-gray-200'/>
              <hr className='absolute top-0 left-0 h-1 bg-gradient-to-r
              from-green-500 to-green-600 border-none transition-all duration-2000'
              style={{width: `${activeSectionIndex * 100 / (sections.length - 1)}%`}}/>

              {/* Section Navigation */}
              <div className='flex justify-between items-center mb-6 border-b
              border-gray-300 py-1'>

                <div className='flex items-center gap-2'>
                  <TemplateSelector selectedTemplate={resumeData.template} onChange=
                  {(template)=> patchResume({ template })} />
                  <ColorPicker selectedColor={resumeData.accent_color} onChange=
                  {(color)=>patchResume({ accent_color: color })} />
                </div>

                <div className='flex items-center'>
                  {activeSectionIndex !== 0 && (
                    <button onClick={()=> setActiveSectionIndex((prevIndex)=> Math.max(prevIndex - 1, 0))} className='flex items-center gap-1 p-3 rounded-lg
                    text-sm font-medium text-gray-600 hover:bg-gray-50
                    transition-all' disabled={activeSectionIndex === 0}>
                      <ChevronLeft className='size-4' /> Previous
                    </button>
                  )}

                   <button onClick={()=> setActiveSectionIndex((prevIndex)=> Math.min(prevIndex +1, sections.length - 1))} className={`flex
                    items-center gap-1 p-3 rounded-1g text-sm font-medium
                    text-gray-600 hover:bg-gray-50 transition-all ${activeSectionIndex === sections.length - 1 && 'opacity-50'}`} disabled={activeSectionIndex === sections.length - 1}>
                           Next <ChevronRight className='size-4' />
                    </button>
                </div>
              </div>

              {/* Form Content */}
              <div className='space-y-6'>
                {activeSection.id === 'personal' && (
                  <PersonalInfoForm data={resumeData.personal_info} onChange=
                  {(data)=>patchResume({
                    personal_info: data,
                    ...(typeof data.image === 'object' && data.image && resumeData.template !== 'minimal-image'
                      ? { template: 'minimal-image' }
                      : {})
                  })}
                  removeBackground={removeBackground}
                  setRemoveBackground={setRemoveBackground}/>
                )}
                {activeSection.id === 'summary' && (
                  <ProfessionalSummaryForm data={resumeData.professional_summary}
                  onChange={(data)=> patchResume({ professional_summary: data })}/>
                )}
                {activeSection.id === 'experience' && (
                  <ExperienceForm data={resumeData.experience}
                  onChange={(data)=> patchResume({ experience: data })} />
                )}
                {activeSection.id === 'education' && (
                  <EducationForm data={resumeData.education}
                  onChange={(data)=> patchResume({ education: data })} />
                )}
                {activeSection.id === 'projects' && (
                  <ProjectForm
                  data={resumeData.project}
                  onChange={(data)=> patchResume({ project: data })} />
                )}
                {activeSection.id === 'achievements' && <div className="space-y-3">
                  <h3>Achievements and certifications</h3>
                  <label>One entry per line
                    <textarea rows={9} className="w-full p-3 text-sm"
                      value={(resumeData.achievements ?? []).map(row => [row.title, row.description].filter(Boolean).join(': ')).join('\n')}
                      onChange={event => patchResume({ achievements: event.target.value.split('\n')
                        .map(description => ({ title: '', description })) })} />
                  </label>
                </div>}
                {activeSection.id === 'skills' && (
                  <SkillsForm
                  data={resumeData.skills}
                  onChange={(data)=> patchResume({ skills: data })} />
                )}
              </div>

              <button disabled={writing} onClick={saveResume} className='bg-gradient-to-br from-green-100 to-green-200
              ring-green-300 text-green-600 ring hover:ring-green-400
              transition-all rounded-md px-6 py-2 mt-6 text-sm'>
                Save Changes
              </button>
            </div>
          </div>

          {/* Right Panel - Preview */}
          <div className='lg:col-span-7 max-lg:mt-6'>
            <div className='relative w-full'>
              <div className='absolute bottom-3 left-0 right-0 flex items-center
              justify-end gap-2'>
                  {resumeData.public && (
                    <button onClick={handleShare} className='flex items-center p-2 px-4 gap-2 text-xs
                    bg-gradient-to-br from-blue-100 to-blue-200 text-blue-600
                    rounded-lg ring-blue-300 hover:ring transition-colors'>
                      <Share2Icon className='size-4'/> Share
                    </button>
                  )}

                  <button disabled={writing} onClick={changeResumeVisibility} className='flex items-center p-2 px-4 gap-2 text-xs
                  bg-gradient-to-br from-purple-100 to-purple-200 text-purple-600
                  ring-blue-300 rounded-lg hover:ring transition-colors'>
                    {resumeData.public ? <EyeIcon className='size-4'/> :
                    <EyeOffIcon className='size-4'/>}
                    {resumeData.public ? 'Public' : 'Private'}
                  </button>
                  {resumeData.template !== 'tecnoai' && <button onClick={downloadResume} className='flex items-center gap-2 px-6 py-2 text-xs
                  bg-gradient-to-br from-green-100 to-green-200 text-green-600
                  rounded-lg ring-green-300 hover:ring transition-colors'>
                    <DownloadIcon className='size-4'/> Download
                  </button>}
                </div>
              </div>

            <TecnoExport key={resumeData.template} resume={resumeData} />
            {resumeData.template !== 'tecnoai' && <ResumePreview data={resumeData} template={resumeData.template}
            accentColor={resumeData.accent_color} />}
          </div>
        </div>
      </div>

    </div>
  )
}

export default ResumeBuilder
