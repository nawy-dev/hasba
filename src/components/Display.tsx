import type { CSSProperties } from 'react'
import type { CalculatorError, CalculatorState } from '../lib/calculator'
import { formatForScreen, type DigitStyle } from '../lib/format'
import type { HistoryItem } from '../lib/storage'
import { Icon } from './Icon'

const errorMessages: Record<CalculatorError, string> = {
  'divide-by-zero': 'لا يمكن القسمة على صفر',
  domain: 'الدالة غير معرّفة لهذا الرقم',
  overflow: 'النتيجة أكبر مما يمكن عرضه',
}

type Props = {
  state: CalculatorState
  preview: string | null
  tape: HistoryItem[]
  digits: DigitStyle
  onRecall: (result: string) => void
  onCopy: () => void
}

export function Display({ state, preview, tape, digits, onRecall, onCopy }: Props) {
  const show = (text: string) => formatForScreen(text, digits)
  const value = show(state.display)

  return (
    <div className="screen">
      {tape.length > 0 && (
        <ol className="tape" aria-label="آخر العمليات">
          {tape.map((item) => (
            <li key={item.time}>
              <button onClick={() => onRecall(item.result)} aria-label={`استخدام النتيجة ${show(item.result)}`}>
                <span className="num">{show(item.expression.replace(/ =$/, ''))}</span>
                <strong className="num">{show(item.result)}</strong>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="current">
        <div className="expression num">{show(state.expression)}</div>
        {state.error ? (
          <output className="error-message" aria-live="assertive">{errorMessages[state.error]}</output>
        ) : (
          <output
            className="result num"
            style={{ '--chars': Math.max(value.length, 1) } as CSSProperties}
            aria-live="polite"
            onClick={onCopy}
          >
            {value}
          </output>
        )}
        <div className="under-result">
          {!state.error && (
            <button className="icon-button copy-button" onClick={onCopy} aria-label="نسخ النتيجة"><Icon name="copy" /></button>
          )}
          {preview !== null && <span className="preview num" data-testid="preview">= {show(preview)}</span>}
        </div>
      </div>
    </div>
  )
}
