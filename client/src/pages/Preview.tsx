import type { Resume } from '../types'
import { errorMessage } from '../utils/errorMessage'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import ResumePreview from '../components/ResumePreview'
import Loader from '../components/Loader'
import { ArrowLeftIcon } from 'lucide-react'
import api from '../configs/api'

const Preview = () => {
  const { resumeId } = useParams()
  return <PublicResume key={resumeId} resumeId={resumeId} />
}

function PublicResume({ resumeId }: { resumeId: string | undefined }) {
  const [isLoading, setIsLoading] = useState(true)
  const [resumeData, setResumeData] = useState<Resume | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const loadResume = async () => {
      try {
        const { data } = await api.get<{ resume: Resume }>('/api/resumes/public/' + resumeId, { signal: controller.signal })
        if (!controller.signal.aborted) setResumeData(data.resume)
      } catch (error) {
        if (!controller.signal.aborted) console.log(errorMessage(error))
      }finally{
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }
    loadResume()
    return () => controller.abort()
  }, [resumeId])
  return resumeData ? (
    <div className='bg-slate-100'>
      <div className='max-w-3xl mx-auto py-10'>
        {resumeData.template === 'tecnoai' && <p className="mb-4 text-center text-sm text-slate-600 print:hidden">
          Web preview. The downloaded TecnoAI PDF uses a different layout.
        </p>}
        <ResumePreview data={resumeData} template={resumeData.template}
        accentColor={resumeData.accent_color} classes='py-4 bg-white' />
      </div>

    </div>
  ) : (
    <div>
      {isLoading ? <Loader /> : (
        <div className='flex flex-col items-center justify-center h-screen'>
          <p className='text-center text-6xl text-slate-400 font-medium'>Resume not found</p>
          <a href="/" className='mt-6 bg-green-500 hover:bg-green-600
          text-white rounded-full px-6 h-9 m-1 ring-offset-1 ring-1
          ring-green-400 flex items-center transition-colors'>
            <ArrowLeftIcon className='mr-2 size-4' />
            go to home page
          </a>
        </div>
      )}
    </div>
  )
}

export default Preview
