import { isAxiosError } from 'axios'

export function errorMessage(error: unknown, fallback = 'Request failed'): string {
  if (isAxiosError(error)) {
    const message: unknown = error.response?.data?.message
    if (typeof message === 'string' && message.trim()) return message
  }
  return error instanceof Error && error.message ? error.message : fallback
}
