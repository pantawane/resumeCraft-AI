import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return <dialog ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); close() }} className="rc-modal">
    <div className="rc-between"><h2>{title}</h2><button type="button" className="rc-icon" aria-label="Close" onClick={close}><X /></button></div>
    {children}
  </dialog>
}

export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="rc-panel">
    <header className="rc-between"><h2>{title}</h2>{action}</header>
    {children}
  </section>
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rc-empty">{children}</div>
}
