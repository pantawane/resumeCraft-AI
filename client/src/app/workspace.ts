import type { Job } from '../types'
import { useOutletContext } from 'react-router-dom'
import type { Profile } from '../utils/evidence'

export type ApplicationDraft = Partial<Omit<Job, '_id' | 'createdAt' | 'appliedDate'>>

export interface WorkspaceDrafts {
  application?: ApplicationDraft
  setApplication: (draft?: ApplicationDraft) => void
  savingProfile: boolean
  setSavingProfile: (saving: boolean) => void
  profile?: Profile
  setProfile: (profile?: Profile) => void
  job?: { selected: string; prompt: string }
  setJob: (job?: { selected: string; prompt: string }) => void
}

export function useWorkspace() {
  return useOutletContext<WorkspaceDrafts>()
}
