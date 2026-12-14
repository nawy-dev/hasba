export type Operator = '+' | '−' | '×' | '÷'
export type ScientificFunction = 'sin' | 'cos' | 'tan' | 'ln' | 'log' | 'sqrt' | 'square' | 'inverse'

export type AngleMode = 'deg' | 'rad'
export type CalculatorError = 'divide-by-zero' | 'domain' | 'overflow'

export type CalculatorState = {
  display: string
  storedValue: number | null
  pendingOperator: Operator | null
  waitingForOperand: boolean
  expression: string
  justEvaluated: boolean
  /** The display holds a computed value (π, √, %), so the next digit replaces it. */
  computed: boolean
  error: CalculatorError | null
}

export const createInitialState = (): CalculatorState => ({
  display: '0',
  storedValue: null,
  pendingOperator: null,
  waitingForOperand: false,
  expression: '',
  justEvaluated: false,
  computed: false,
  error: null,
})

const ERROR = 'خطأ'
const MAX_DIGITS = 15

const formatNumber = (value: number): string => {
  if (!Number.isFinite(value)) return ERROR
  if (Object.is(value, -0)) return '0'
  // Whole numbers that a double holds exactly must not be rounded away.
  if (Number.isSafeInteger(value)) return String(value)
  const rounded = Number.parseFloat(value.toPrecision(12))
  return String(rounded)
}

const numericDisplay = (display: string): number => Number(display.replace(',', '.'))

const calculate = (left: number, operator: Operator, right: number): number => {
  switch (operator) {
    case '+': return left + right
    case '−': return left - right
    case '×': return left * right
    case '÷': return right === 0 ? Number.NaN : left / right
  }
}

const scientificLabel = (fn: ScientificFunction, angle: AngleMode): string => {
  const degrees = angle === 'deg' ? '°' : ''
  const labels: Record<ScientificFunction, string> = {
    sin: `sin${degrees}`, cos: `cos${degrees}`, tan: `tan${degrees}`, ln: 'ln', log: 'log', sqrt: '√', square: 'sqr', inverse: '1/',
  }
  return labels[fn]
}

// sin(180°) is 1.2e-16 in floating point; show it as the zero it is.
const snapToZero = (value: number): number => Math.abs(value) < 1e-12 ? 0 : value

const scientificValue = (value: number, fn: ScientificFunction, angle: AngleMode): number => {
  const radians = angle === 'deg' ? value * Math.PI / 180 : value
  switch (fn) {
    case 'sin': return snapToZero(Math.sin(radians))
    case 'cos': return snapToZero(Math.cos(radians))
    case 'tan': return Math.abs(Math.cos(radians)) < 1e-12 ? Number.NaN : snapToZero(Math.tan(radians))
    case 'ln': return value > 0 ? Math.log(value) : Number.NaN
    case 'log': return value > 0 ? Math.log10(value) : Number.NaN
    case 'sqrt': return value >= 0 ? Math.sqrt(value) : Number.NaN
    case 'square': return value ** 2
    case 'inverse': return value === 0 ? Number.NaN : 1 / value
  }
}

const recover = (): CalculatorState => createInitialState()

const failure = (error: CalculatorError, expression: string): CalculatorState => ({
  ...createInitialState(), display: ERROR, expression, error,
})

export function inputDigit(state: CalculatorState, digit: string): CalculatorState {
  if (!/^\d$/.test(digit)) return state
  if (state.display === ERROR || state.justEvaluated) return { ...createInitialState(), display: digit }
  if (state.waitingForOperand || state.computed) return { ...state, display: digit, waitingForOperand: false, computed: false }
  if (state.display.replace('-', '').replace('.', '').length >= MAX_DIGITS) return state
  return { ...state, display: state.display === '0' ? digit : `${state.display}${digit}` }
}

export function inputDecimal(state: CalculatorState): CalculatorState {
  if (state.justEvaluated || state.display === ERROR) return { ...createInitialState(), display: '0.' }
  if (state.waitingForOperand || state.computed) return { ...state, display: '0.', waitingForOperand: false, computed: false }
  return state.display.includes('.') ? state : { ...state, display: `${state.display}.` }
}

export function inputConstant(state: CalculatorState, value: number): CalculatorState {
  if (!Number.isFinite(value)) return recover()
  const base = state.justEvaluated || state.display === ERROR ? createInitialState() : state
  return { ...base, display: formatNumber(value), waitingForOperand: false, justEvaluated: false, computed: true }
}

/** Puts an earlier result back in the display, keeping any operation in progress. */
export const recall = (state: CalculatorState, result: string): CalculatorState =>
  inputConstant(state, Number(result))

export function applyScientific(state: CalculatorState, fn: ScientificFunction, angle: AngleMode = 'deg'): CalculatorState {
  if (state.display === ERROR) return recover()
  const current = numericDisplay(state.display)
  const result = scientificValue(current, fn, angle)
  const label = `${scientificLabel(fn, angle)}(${formatNumber(current)})`
  if (!Number.isFinite(result)) {
    const error = fn === 'inverse' ? 'divide-by-zero' : fn === 'square' ? 'overflow' : 'domain'
    return failure(error, label)
  }
  const hasPendingOperation = state.storedValue !== null && state.pendingOperator !== null
  return {
    ...state,
    display: formatNumber(result),
    waitingForOperand: false,
    justEvaluated: !hasPendingOperation,
    computed: true,
    expression: hasPendingOperation ? `${formatNumber(state.storedValue!)} ${state.pendingOperator} ${label}` : label,
  }
}

const operationError = (operator: Operator, right: number): CalculatorError =>
  operator === '÷' && right === 0 ? 'divide-by-zero' : 'overflow'

export function chooseOperator(state: CalculatorState, operator: Operator): CalculatorState {
  if (state.display === ERROR) return recover()
  const current = numericDisplay(state.display)
  if (state.storedValue === null) {
    return { ...state, storedValue: current, pendingOperator: operator, waitingForOperand: true, expression: `${formatNumber(current)} ${operator}`, justEvaluated: false }
  }
  if (state.pendingOperator && !state.waitingForOperand) {
    const result = calculate(state.storedValue, state.pendingOperator, current)
    if (!Number.isFinite(result)) return failure(operationError(state.pendingOperator, current), `${formatNumber(state.storedValue)} ${state.pendingOperator} ${formatNumber(current)}`)
    return { ...state, display: formatNumber(result), storedValue: result, pendingOperator: operator, waitingForOperand: true, expression: `${formatNumber(result)} ${operator}`, justEvaluated: false, computed: false }
  }
  return { ...state, pendingOperator: operator, expression: `${formatNumber(state.storedValue)} ${operator}` }
}

export function applyPercent(state: CalculatorState): CalculatorState {
  if (state.display === ERROR) return recover()
  const current = numericDisplay(state.display)
  const percent = state.storedValue !== null && state.pendingOperator !== null && !['×', '÷'].includes(state.pendingOperator)
    ? current * (state.storedValue / 100)
    : current / 100
  return {
    ...state,
    display: formatNumber(percent),
    expression: state.pendingOperator ? state.expression : '',
    waitingForOperand: false,
    justEvaluated: false,
    computed: true,
  }
}

export function toggleSign(state: CalculatorState): CalculatorState {
  if (state.display === ERROR || state.display === '0') return state
  return { ...state, display: state.display.startsWith('-') ? state.display.slice(1) : `-${state.display}`, justEvaluated: false }
}

export function backspace(state: CalculatorState): CalculatorState {
  if (state.waitingForOperand || state.justEvaluated || state.computed || state.display === ERROR) return state
  const next = state.display.length > 1 ? state.display.slice(0, -1) : '0'
  return { ...state, display: next === '-' ? '0' : next }
}

export function clearEntry(state: CalculatorState): CalculatorState {
  if (state.display === ERROR) return recover()
  return { ...state, display: '0', waitingForOperand: false, justEvaluated: false, computed: false }
}

export function allClear(): CalculatorState {
  return createInitialState()
}

export function evaluate(state: CalculatorState): CalculatorState {
  if (state.display === ERROR) return recover()
  if (state.storedValue === null || state.pendingOperator === null) return state
  const current = numericDisplay(state.display)
  const result = calculate(state.storedValue, state.pendingOperator, current)
  const expression = `${formatNumber(state.storedValue)} ${state.pendingOperator} ${formatNumber(current)} =`
  if (!Number.isFinite(result)) return failure(operationError(state.pendingOperator, current), expression)
  return {
    ...createInitialState(),
    display: formatNumber(result),
    waitingForOperand: true,
    expression,
    justEvaluated: true,
  }
}

/** The result the pending operation would give right now, or null when there is nothing to preview. */
export function preview(state: CalculatorState): string | null {
  if (state.storedValue === null || state.pendingOperator === null || state.waitingForOperand) return null
  const next = evaluate(state)
  return next.error ? null : next.display
}

export const isError = (state: CalculatorState): boolean => state.display === ERROR
