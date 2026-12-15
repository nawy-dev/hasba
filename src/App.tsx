import { useEffect, useRef, useState } from 'react'
import { Display } from './components/Display'
import { HistoryPanel } from './components/HistoryPanel'
import { Icon } from './components/Icon'
import { desktopFunctions, keyForKeyboard, keypad, phoneFunctions, type Action, type Key } from './components/keys'
import { Shortcuts } from './components/Shortcuts'
import {
  allClear, backspace, clearEntry, closeParenthesis, createInitialState, evaluate, inputConstant, inputDecimal,
  inputDigit, inputFunction, inputOperator, inputPostfix, isCalculation, openParenthesis, preview, recall,
  toggleParenthesis, toggleSign, type AngleMode, type CalculatorState,
} from './lib/calculator'
import { copyText } from './lib/clipboard'
import { complete, formatNumber, formatTokens, solve } from './lib/expression'
import { formatForScreen, localizeDigits, normalizePasted, toLatinDigits, type DigitStyle } from './lib/format'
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
    case 'operator': return inputOperator(state, action.value)
    case 'bracket': return toggleParenthesis(state)
    case 'open': return openParenthesis(state)
    case 'close': return closeParenthesis(state)
    case 'postfix': return inputPostfix(state, action.value)
    case 'function': return inputFunction(state, action.value)
    case 'constant': return inputConstant(state, action.value)
    case 'sign': return toggleSign(state)
    case 'backspace': return backspace(state)
    case 'clear': return clearEntry(state)
    case 'allClear': return allClear()
    case 'equals': return evaluate(state, angle)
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
  const wide = useMediaQuery('(min-width: 900px) and (min-height: 521px)')
  const sheetActive = sheetOpen && !wide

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
    if (action.type === 'equals' && state.answer === null && next.answer !== null && isCalculation(state)) {
      const time = Math.max(Date.now(), (history[0]?.time ?? 0) + 1)
      const entry = { expression: `${formatTokens(next.tokens)} =`, result: formatNumber(next.answer), value: next.answer, time }
      saveHistory([entry, ...history].slice(0, HISTORY_LIMIT))
    }
    setState(next)
  }

  const closeSheet = () => {
    setSheetOpen(false)
    // The trigger is still inert during this render, so focus it on the next frame.
    requestAnimationFrame(() => historyButton.current?.focus({ preventScroll: true }))
  }

  const reuseResult = (item: HistoryItem) => {
    run({ type: 'recall', value: item.value ?? Number(item.result) })
    if (sheetActive) closeSheet()
  }

  const notify = (text: string) => {
    window.clearTimeout(toastTimer.current)
    setToast({ text, visible: true })
    toastTimer.current = window.setTimeout(() => setToast((current) => ({ ...current, visible: false })), 1800)
  }

  const copy = async (result: string) => {
    const copied = await copyText(result)
    notify(copied ? `تم نسخ ${formatForScreen(result, digits)}` : 'تعذّر النسخ من هذا المتصفح')
  }

  /** The number on screen: the answer, or what the expression is worth so far. */
  const copyCurrent = () => {
    if (state.answer !== null) return copy(formatNumber(state.answer))
    const outcome = solve(complete(state.tokens), angle)
    if ('value' in outcome) return copy(formatNumber(outcome.value))
    notify('لا توجد نتيجة لنسخها')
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
      const key = keyForKeyboard(toLatinDigits(event.key))
      if (!key) return
      event.preventDefault()
      run(key.action)
      window.clearTimeout(flashTimer.current)
      setFlash(key.id)
      flashTimer.current = window.setTimeout(() => setFlash(''), 120)
    }
    const onPaste = (event: ClipboardEvent) => {
      if (sheetActive) return
      const text = normalizePasted(event.clipboardData?.getData('text') ?? '')
      const pasted = Array.from(text, (character) => keyForKeyboard(character))
      event.preventDefault()
      // Letters are shortcuts when typed, but pasted words are not a calculation.
      if (!text || /[a-df-z]/i.test(text) || pasted.some((key) => !key)) return notify('تعذّر لصق هذا النص')
      setState(pasted.reduce((current, key) => reduce(current, key!.action, angle), state))
    }
    window.addEventListener('paste', onPaste)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('paste', onPaste)
    }
  })

  const keyFace = (key: Key) => {
    if (key.action.type === 'function' || key.action.type === 'constant') return key.label
    if (key.id === '⁻¹' || key.id === '²' || key.id === '!' || key.id === '^') return key.label
    if (key.id === 'decimal' && digits === 'arabic') return '٫'
    return localizeDigits(key.label, digits)
  }

  const lastToken = state.tokens.at(-1)
  const renderKey = (key: Key, className: string) => (
    <button
      key={key.id}
      className={`${className} ${key.kind ?? ''}`}
      data-pressed={flash === key.id || undefined}
      aria-label={key.aria}
      aria-pressed={key.kind === 'operator' ? state.answer === null && lastToken?.type === 'op' && lastToken.value === key.id : undefined}
      onClick={() => run(key.action)}
    >
      {keyFace(key)}
    </button>
  )

  const expression = formatTokens(state.tokens)
  const answer = state.answer === null ? null : formatNumber(state.answer)
  const pending = preview(state, angle)
  // The newest entry is already on screen right after "=", so the tape starts below it.
  const alreadyShown = answer !== null && history[0]?.expression === `${expression} =` ? 1 : 0
  const tape = wide ? [] : history.slice(alreadyShown, alreadyShown + 3).reverse()

  const angleToggle = (
    <button className="angle-toggle" onClick={() => setAngle(angle === 'deg' ? 'rad' : 'deg')} aria-label={angle === 'deg' ? 'الزوايا بالدرجات، التبديل إلى الراديان' : 'الزوايا بالراديان، التبديل إلى الدرجات'}>
      {angle === 'deg' ? 'درجات' : 'راديان'}
    </button>
  )

  return (
    <div
      className={`app ${wide ? 'web' : 'phone'} ${!wide && scientific ? 'with-scientific' : ''}`}
      // A tap must not leave focus on a button, or the next Enter would press it again instead of "=".
      onMouseDown={(event) => { if ((event.target as HTMLElement).closest('button')) event.preventDefault() }}
    >
      <header className="topbar" inert={sheetActive}>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">ن</span>
          <h1>حاسبة ناوي</h1>
        </div>
        <div className="top-actions">
          <button className="icon-button digits-button" onClick={() => setDigits(digits === 'latin' ? 'arabic' : 'latin')} aria-label={digits === 'latin' ? 'استخدام الأرقام العربية ١٢٣' : 'استخدام الأرقام 123'}>
            {digits === 'latin' ? '١٢٣' : '123'}
          </button>
          <button className="icon-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          {!wide && (
            <button ref={historyButton} className="icon-button" onClick={() => setSheetOpen(true)} aria-label="فتح سجل العمليات" aria-expanded={sheetOpen}>
              <Icon name="history" />
            </button>
          )}
        </div>
      </header>

      <main className="workspace">
        <section className="calculator" aria-label="حاسبة ناوي" inert={sheetActive}>
          <Display
            above={answer === null ? '' : `${expression} =`}
            main={answer === null ? expression || '0' : answer.replace(/^-/, '−')}
            preview={pending === null ? null : formatNumber(pending).replace(/^-/, '−')}
            error={state.error}
            tape={tape}
            digits={digits}
            onRecall={reuseResult}
            onCopy={copyCurrent}
            onBackspace={() => run({ type: 'backspace' })}
          />

          {wide ? (
            <div className="function-panel" role="group" aria-label="الدوال العلمية">
              {desktopFunctions.map((key) => renderKey(key, 'function-key'))}
              {angleToggle}
            </div>
          ) : (
            <>
              <div className="mode-row">
                <div className="segmented" role="group" aria-label="نوع الحاسبة">
                  <button aria-pressed={!scientific} onClick={() => setScientific(false)}>أساسية</button>
                  <button aria-pressed={scientific} onClick={() => setScientific(true)}>علمية</button>
                </div>
                {scientific && angleToggle}
              </div>
              {scientific && (
                <div className="scientific-pad" role="group" aria-label="الدوال العلمية">
                  {phoneFunctions.map((key) => renderKey(key, 'function-key'))}
                </div>
              )}
            </>
          )}

          <div className="keypad">{keypad.map((key) => renderKey(key, 'key'))}</div>
        </section>

        <HistoryPanel
          history={history}
          digits={digits}
          docked={wide}
          open={sheetActive}
          canUndo={cleared.length > 0}
          onClose={closeSheet}
          footer={wide ? <Shortcuts /> : undefined}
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
