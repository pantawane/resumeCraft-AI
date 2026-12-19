import type { Request } from 'express';
import type { InferSchemaType } from 'mongoose';
import type Resume from '../models/Resume.js';

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export type Body<T> = Request<Record<string, string>, unknown, T>;
export type StoredResume = InferSchemaType<typeof Resume.schema>;
export type ResumeInput = Partial<Pick<StoredResume,
  'skills' | 'professional_summary' | 'experience' | 'project' | 'education' | 'personal_info'
>>;
export interface JobInput {
  jobId?: string;
  __v?: number;
  company?: string;
  position?: string;
  status?: string;
  salary?: string;
  location?: string;
  notes?: string;
  jobUrl?: string;
  description?: string;
  coverLetter?: string;
  originalResumeId?: string;
  optimizedResumeId?: string;
  matchScore?: number | null;
}
