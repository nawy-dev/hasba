import { useEffect, useRef, type ReactNode } from 'react'
import { formatForScreen, type DigitStyle } from '../lib/format'
import type { HistoryItem } from '../lib/storage'
import { Icon } from './Icon'

type Props = {
  history: HistoryItem[]
  digits: DigitStyle
  /** On wide screens the panel sits beside the calculator; otherwise it is a bottom sheet. */
  docked: boolean
  open: boolean
  canUndo: boolean
  onClose: () => void
  footer?: ReactNode
  onRecall: (item: HistoryItem) => void
  onCopy: (result: string) => void
  onClear: () => void
  onUndo: () => void
}

export function HistoryPanel({ history, digits, docked, open, canUndo, footer, onClose, onRecall, onCopy, onClear, onUndo }: Props) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const show = (text: string) => formatForScreen(text, digits)
  const visible = docked || open

  useEffect(() => {
    if (open && !docked) closeButton.current?.focus({ preventScroll: true })
  }, [open, docked])

  return (
    <>
      {!docked && <div className={`backdrop ${open ? 'open' : ''}`} onClick={onClose} aria-hidden="true" />}
      <aside
        className={`history ${docked ? 'docked' : 'sheet'} ${open ? 'open' : ''}`}
        role={docked ? undefined : 'dialog'}
        aria-modal={docked ? undefined : true}
        aria-label="سجل العمليات"
        inert={!visible}
      >
        <div className="history-heading">
          <h2>السجل</h2>
          <div>
            {history.length > 0 && <button className="text-button" onClick={onClear}>مسح السجل</button>}
            {!docked && <button ref={closeButton} className="icon-button" onClick={onClose} aria-label="إغلاق السجل"><Icon name="close" /></button>}
          </div>
        </div>
        {history.length === 0 ? (
          <div className="empty-history">
            <p>احسب أي عملية ثم اضغط = لتظهر هنا.</p>
            <small>السجل محفوظ على جهازك فقط.</small>
            {canUndo && <button className="text-button" onClick={onUndo}>استرجاع السجل الممسوح</button>}
          </div>
        ) : (
          <ul className="history-list">
            {history.map((item) => (
              <li key={item.time}>
                <button className="history-item" onClick={() => onRecall(item)} aria-label={`استخدام النتيجة ${show(item.result)}`}>
                  <span className="num">{show(item.expression)}</span>
                  <strong className="num">{show(item.result)}</strong>
                </button>
                <button className="icon-button" onClick={() => onCopy(item.result)} aria-label={`نسخ النتيجة ${show(item.result)}`}><Icon name="copy" /></button>
              </li>
            ))}
          </ul>
        )}
        {footer}
      </aside>
    </>
  )
}
