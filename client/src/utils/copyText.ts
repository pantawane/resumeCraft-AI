import toast from 'react-hot-toast'

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    toast.success('Copied to clipboard!')
    return true
  } catch {
    toast.error('Clipboard unavailable. Select the text and copy it manually.')
    return false
  }
}
