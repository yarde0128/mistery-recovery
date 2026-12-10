import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'

export function Meter({
  label, value, max, tone = 'health',
}: {
  label: string
  value: number
  max: number
  tone?: 'health' | 'revival' | 'danger' | 'suppression' | 'ready'
}) {
  return (
    <div
      className={`meter meter--${tone}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <span style={{ width: `${max > 0 ? Math.min(100, Math.max(0, value / max * 100)) : 0}%` }} />
    </div>
  )
}

export type GlyphName = 'eye' | 'seal' | 'warning' | 'route' | 'book' | 'log' | 'cross' | 'layers' | 'coin' | 'bolt'

const SYMBOLS: Record<GlyphName, string> = {
  eye: '◉', seal: '◇', warning: '△', route: '⌘', book: '▤',
  log: '≡', cross: '+', layers: '≋', coin: '◇', bolt: 'ϟ',
}

export function Glyph({ name }: { name: GlyphName }) {
  return <span className={`glyph glyph--${name}`} aria-hidden="true">{SYMBOLS[name]}</span>
}

export function Modal({
  title, kicker, children, onClose, wide = false,
}: {
  title: string
  kicker?: string
  children: ReactNode
  onClose?: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const headingId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? 'modal--wide' : ''}`}
      aria-labelledby={headingId}
      onCancel={event => { event.preventDefault(); onClose?.() }}
      onClick={event => { if (event.target === event.currentTarget) onClose?.() }}
    >
      <div className="modal__surface">
        <div className="modal__heading">
          <div>
            {kicker && <p className="eyebrow">{kicker}</p>}
            <h2 id={headingId}>{title}</h2>
          </div>
          {onClose && (
            <button type="button" className="button button--quiet icon-button" aria-label="关闭弹窗" onClick={onClose}>×</button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  )
}
