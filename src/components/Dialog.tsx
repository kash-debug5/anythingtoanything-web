import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

export function Dialog({ title, onClose, children, className }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    // showModal() focuses the close button; start in the first field instead. On a touch screen, a search field would bring up the keyboard.
    const field = d.querySelector<HTMLElement>('.dlg-body input:not([type=hidden]), .dlg-body select, .dlg-body textarea')
    if (!(field?.getAttribute('type') === 'search' && matchMedia('(pointer: coarse)').matches)) field?.focus()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="dlg">
        <div className="dlg-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="dlg-body">{children}</div>
      </div>
    </dialog>
  )
}
