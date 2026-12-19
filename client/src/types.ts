export interface Account {
  _id: string
  name: string
  email: string
}

export interface Session {
  user: Account
  token: string
}

export interface PersonalInfo {
  full_name: string
  profession: string
  email: string
  phone: string
  location: string
  linkedin: string
  website: string
  coding_profile?: string
  image?: string | File
}

export interface Experience {
  company: string
  position: string
  start_date: string
  end_date: string
  description: string
  is_current: boolean
}

export interface Education {
  institution: string
  degree: string
  field: string
  graduation_date: string
  gpa: string
}

export interface Project {
  repository?: string
  demo?: string
  tests_url?: string
  name: string
  type: string
  description: string
}

export interface ResumeListItem {
  _id: string
  title: string
  updatedAt: string
}

export interface Resume extends Omit<ResumeListItem, 'updatedAt'> {
  template: string
  accent_color: string
  personal_info: PersonalInfo
  professional_summary: string
  experience: Experience[]
  project: Project[]
  education: Education[]
  skills: string[]
  achievements?: { title: string; description: string }[]
  public: boolean
}

export interface EditProps<T> {
  data: T
  onChange: (value: T) => void
}

export interface TemplateProps {
  data: Resume
  accentColor: string
}

export type JobStatus = 'saved' | 'prepared' | 'assessment' | 'applied' | 'interview' | 'offer' | 'rejected'

export interface Job {
  __v: number
  _id: string
  company: string
  position: string
  location: string
  salary: string
  notes: string
  jobUrl: string
  createdAt: string
  appliedDate: string | null
  description: string
  coverLetter: string
  originalResumeId?: string
  optimizedResumeId?: string
  matchScore: number | null
  status: JobStatus
}

export type InterviewCategory = 'technical' | 'behavioral' | 'situational' | 'resume_based'
export type Questions = { candidate_name: string; job_title: string } & Record<InterviewCategory, {
  question: string
  difficulty: 'Easy' | 'Medium' | 'Hard'
  tip: string
}[]>

export interface Suggestions {
  original: string
  suggestions: { text: string; improvement: string }[]
}
