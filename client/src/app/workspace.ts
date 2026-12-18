import { useOutletContext } from 'react-router-dom'
import type { Profile } from '../utils/evidence'

export interface WorkspaceDrafts {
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
