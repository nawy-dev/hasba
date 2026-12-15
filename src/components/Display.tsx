import { useEffect, useRef, type CSSProperties } from 'react'
import type { CalculatorError } from '../lib/calculator'
import { formatForScreen, type DigitStyle } from '../lib/format'
import type { HistoryItem } from '../lib/storage'
import { Icon } from './Icon'

const errorMessages: Record<CalculatorError, string> = {
  'divide-by-zero': 'لا يمكن القسمة على صفر',
  domain: 'العملية غير معرّفة لهذا الرقم',
  overflow: 'النتيجة أكبر مما يمكن عرضه',
}

type Props = {
  /** The finished calculation, shown above the answer after "=". */
  above: string
  /** The expression being written, or the answer. */
  main: string
  preview: string | null
  error: CalculatorError | null
  tape: HistoryItem[]
  digits: DigitStyle
  memory: string | null
  /** Absent where the browser has no share sheet. */
  onShare?: () => void
  onRecall: (item: HistoryItem) => void
  onCopy: () => void
  onBackspace: () => void
}

export function Display({ above, main, preview, error, tape, digits, memory, onShare, onRecall, onCopy, onBackspace }: Props) {
  const show = (text: string) => formatForScreen(text, digits)
  const value = show(main)
  const output = useRef<HTMLOutputElement>(null)

  // A long expression wraps; keep the part being typed in view.
  useEffect(() => {
    if (output.current) output.current.scrollTop = output.current.scrollHeight
  }, [value])

  return (
    <div className="screen">
      {tape.length > 0 && (
        <ol className="tape" aria-label="آخر العمليات">
          {tape.map((item) => (
            <li key={item.time}>
              <button onClick={() => onRecall(item)} aria-label={`استخدام النتيجة ${show(item.result)}`}>
                <span className="num">{show(item.expression.replace(/ =$/, ''))}</span>
                <strong className="num">{show(item.result)}</strong>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="current">
        <div className="above num">{show(above)}</div>
        <output ref={output} className="result num" style={{ '--chars': Math.max(value.length, 1) } as CSSProperties} aria-live="polite">
          {value}
        </output>
        {error && <p className="error-message" role="alert">{errorMessages[error]}</p>}
        <div className="under-result">
          <button className="icon-button" onClick={onCopy} aria-label="نسخ النتيجة"><Icon name="copy" /></button>
          {onShare && <button className="icon-button" onClick={onShare} aria-label="مشاركة النتيجة"><Icon name="share" /></button>}
          {memory !== null && <span className="memory-badge num" aria-label="الذاكرة">M {show(memory)}</span>}
          <span className="preview num" data-testid="preview">{preview !== null && `= ${show(preview)}`}</span>
          <button className="icon-button backspace-button" onClick={onBackspace} aria-label="حذف"><Icon name="backspace" /></button>
        </div>
      </div>
    </div>
  )
}
