import { useEffect, useRef, useState } from 'react'
import { Display } from './components/Display'
import { HistoryPanel } from './components/HistoryPanel'
import { Icon } from './components/Icon'
import { keyIdFor, keys, scientificKeys, type Action, type Key } from './components/keys'
import {
  allClear, applyPercent, applyScientific, backspace, chooseOperator, clearEntry, createInitialState,
  evaluate, inputConstant, inputDecimal, inputDigit, preview, recall, toggleSign,
  type AngleMode, type CalculatorState,
} from './lib/calculator'
import { copyText } from './lib/clipboard'
import { formatForScreen, localizeDigits, toLatinDigits, type DigitStyle } from './lib/format'
import { HISTORY_LIMIT, readHistory, readSetting, writeHistory, writeSetting, type HistoryItem } from './lib/storage'
import { useMediaQuery } from './lib/useMediaQuery'

const THEME_KEY = 'nawy-calc-theme-v2'
const DIGITS_KEY = 'nawy-calc-digits'
const SCIENTIFIC_KEY = 'nawy-calc-scientific'
const ANGLE_KEY = 'nawy-calc-angle'

function reduce(state: CalculatorState, action: Action, angle: AngleMode): CalculatorState {
  switch (action.type) {
    case 'digit': return inputDigit(state, action.value)
    case 'decimal': return inputDecimal(state)
    case 'operator': return chooseOperator(state, action.value)
    case 'percent': return applyPercent(state)
    case 'sign': return toggleSign(state)
    case 'backspace': return backspace(state)
    case 'clear': return clearEntry(state)
    case 'allClear': return allClear()
    case 'equals': return evaluate(state)
    case 'scientific': return applyScientific(state, action.value, angle)
    case 'constant': return inputConstant(state, action.value)
    case 'recall': return recall(state, action.value)
  }
}

const initialTheme = (): 'light' | 'dark' => {
  const stored = readSetting(THEME_KEY)
  if (stored === 'light' || stored === 'dark') return stored
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function App() {
  const [state, setState] = useState(createInitialState)
  const [history, setHistory] = useState(readHistory)
  const [cleared, setCleared] = useState<HistoryItem[]>([])
  const [sheetOpen, setSheetOpen] = useState(false)
  const [scientific, setScientific] = useState(() => readSetting(SCIENTIFIC_KEY) === 'on')
  const [angle, setAngle] = useState<AngleMode>(() => readSetting(ANGLE_KEY) === 'rad' ? 'rad' : 'deg')
  const [digits, setDigits] = useState<DigitStyle>(() => readSetting(DIGITS_KEY) === 'arabic' ? 'arabic' : 'latin')
  const [theme, setTheme] = useState(initialTheme)
  const [toast, setToast] = useState({ text: '', visible: false })
  const [flash, setFlash] = useState('')
  const toastTimer = useRef<number>(undefined)
  const flashTimer = useRef<number>(undefined)
  const historyButton = useRef<HTMLButtonElement>(null)
  const docked = useMediaQuery('(min-width: 900px) and (min-height: 521px)')
  const sheetActive = sheetOpen && !docked

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#000000' : '#f4f1eb')
    writeSetting(THEME_KEY, theme)
  }, [theme])
  useEffect(() => writeSetting(DIGITS_KEY, digits), [digits])
  useEffect(() => writeSetting(SCIENTIFIC_KEY, scientific ? 'on' : 'off'), [scientific])
  useEffect(() => writeSetting(ANGLE_KEY, angle), [angle])

  const saveHistory = (next: HistoryItem[]) => {
    setHistory(next)
    writeHistory(next)
  }

  const run = (action: Action) => {
    const next = reduce(state, action, angle)
    const finished = (action.type === 'equals' && state.pendingOperator) || (action.type === 'scientific' && !state.pendingOperator)
    if (finished && !next.error && next.expression) {
      const time = Math.max(Date.now(), (history[0]?.time ?? 0) + 1)
      const expression = next.expression.endsWith('=') ? next.expression : `${next.expression} =`
      saveHistory([{ expression, result: next.display, time }, ...history].slice(0, HISTORY_LIMIT))
    }
    setState(next)
  }

  const closeSheet = () => {
    setSheetOpen(false)
    // The trigger is still inert during this render, so focus it on the next frame.
    requestAnimationFrame(() => historyButton.current?.focus({ preventScroll: true }))
  }

  const reuseResult = (result: string) => {
    run({ type: 'recall', value: result })
    if (sheetActive) closeSheet()
  }

  const copy = async (result: string) => {
    const copied = await copyText(result)
    window.clearTimeout(toastTimer.current)
    setToast({ text: copied ? `تم نسخ ${formatForScreen(result, digits)}` : 'تعذّر النسخ من هذا المتصفح', visible: true })
    toastTimer.current = window.setTimeout(() => setToast((current) => ({ ...current, visible: false })), 1800)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (sheetActive) {
        if (event.key === 'Escape') closeSheet()
        return
      }
      // Enter and Space on a focused control must keep activating that control.
      if ((event.key === 'Enter' || event.key === ' ') && (event.target as HTMLElement).closest?.('button')) return
      const key = toLatinDigits(event.key)
      const isClearEntry = key === 'c' || key === 'C' || key === 'Delete'
      const id = isClearEntry ? 'clear' : keyIdFor(key)
      if (!id) return
      event.preventDefault()
      run(isClearEntry ? { type: 'clear' } : keys.find((item) => item.id === id)!.action)
      window.clearTimeout(flashTimer.current)
      setFlash(id)
      flashTimer.current = window.setTimeout(() => setFlash(''), 120)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const keyFace = (key: Key) => {
    if (key.id === 'backspace') return <Icon name="backspace" />
    if (key.action.type === 'scientific') return key.label
    if (key.id === 'decimal' && digits === 'arabic') return '٫'
    return localizeDigits(key.label, digits)
  }

  const renderKey = (key: Key, className: string) => (
    <button
      key={key.id}
      className={`${className} ${key.kind ?? ''}`}
      data-pressed={flash === key.id || undefined}
      aria-label={key.aria}
      aria-pressed={key.action.type === 'operator' ? state.waitingForOperand && state.pendingOperator === key.action.value : undefined}
      onClick={() => run(key.action)}
    >
      {keyFace(key)}
    </button>
  )

  // The newest entry is already on screen right after "=", so the tape starts below it.
  const alreadyShown = state.justEvaluated && history[0]?.result === state.display ? 1 : 0
  const tape = docked ? [] : history.slice(alreadyShown, alreadyShown + 3).reverse()

  return (
    <div
      className={`app ${scientific ? 'with-scientific' : ''}`}
      // A tap must not leave focus on a button, or the next Enter would press it again instead of "=".
      onMouseDown={(event) => { if ((event.target as HTMLElement).closest('button')) event.preventDefault() }}
    >
      <header className="topbar" inert={sheetActive}>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">ن</span>
          <h1>Nawy Calc</h1>
        </div>
        <div className="top-actions">
          <button className="icon-button digits-button" onClick={() => setDigits(digits === 'latin' ? 'arabic' : 'latin')} aria-label={digits === 'latin' ? 'استخدام الأرقام العربية ١٢٣' : 'استخدام الأرقام 123'}>
            {digits === 'latin' ? '١٢٣' : '123'}
          </button>
          <button className="icon-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          {!docked && (
            <button ref={historyButton} className="icon-button" onClick={() => setSheetOpen(true)} aria-label="فتح سجل العمليات" aria-expanded={sheetOpen}>
              <Icon name="history" />
            </button>
          )}
        </div>
      </header>

      <main className="workspace">
        <section className="calculator" aria-label="حاسبة ناوي" inert={sheetActive}>
          <Display state={state} preview={preview(state)} tape={tape} digits={digits} onRecall={reuseResult} onCopy={() => copy(state.display)} />

          <div className="mode-row">
            <div className="segmented" role="group" aria-label="نوع الحاسبة">
              <button aria-pressed={!scientific} onClick={() => setScientific(false)}>أساسية</button>
              <button aria-pressed={scientific} onClick={() => setScientific(true)}>علمية</button>
            </div>
            {scientific && (
              <button className="angle-toggle" onClick={() => setAngle(angle === 'deg' ? 'rad' : 'deg')} aria-label={angle === 'deg' ? 'الزوايا بالدرجات، التبديل إلى الراديان' : 'الزوايا بالراديان، التبديل إلى الدرجات'}>
                {angle === 'deg' ? 'درجات' : 'راديان'}
              </button>
            )}
          </div>

          {scientific && (
            <div className="scientific-pad" role="group" aria-label="الدوال العلمية">
              {scientificKeys(angle === 'deg').map((key) => renderKey(key, 'scientific-key'))}
            </div>
          )}

          <div className="keypad">{keys.map((key) => renderKey(key, 'key'))}</div>
        </section>

        <HistoryPanel
          history={history}
          digits={digits}
          docked={docked}
          open={sheetActive}
          canUndo={cleared.length > 0}
          onClose={closeSheet}
          onRecall={reuseResult}
          onCopy={copy}
          onClear={() => { setCleared(history); saveHistory([]) }}
          onUndo={() => { saveHistory(cleared); setCleared([]) }}
        />
      </main>

      <div className={`toast ${toast.visible ? 'visible' : ''}`} role="status">{toast.text}</div>
    </div>
  )
}

export default App
