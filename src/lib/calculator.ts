/** What each key does to the expression being written. */
import {
  complete, endsWithValue, formatNumber, openParentheses, solve,
  type AngleMode, type CalculatorError, type Constant, type MathFunction, type Operator, type Postfix, type Token,
} from './expression'

export type { AngleMode, CalculatorError, Constant, MathFunction, Operator, Postfix } from './expression'

export type CalculatorState = {
  tokens: Token[]
  /** Set once "=" is pressed; `tokens` then holds the calculation that produced it. */
  answer: number | null
  error: CalculatorError | null
}

const MAX_DIGITS = 15
const MAX_TOKENS = 200

export const createInitialState = (): CalculatorState => ({ tokens: [], answer: null, error: null })

const valueToken = (value: number): Token => ({ type: 'num', text: formatNumber(value), exact: value })
const times: Token = { type: 'op', value: '×' }

const editing = (tokens: Token[]): CalculatorState => ({ tokens, answer: null, error: null })

/** The expression that a key continues: after "=", that is the answer itself. */
const continued = (state: CalculatorState): Token[] =>
  state.answer === null ? state.tokens : [valueToken(state.answer)]

const update = (state: CalculatorState, tokens: Token[]): CalculatorState =>
  tokens.length > MAX_TOKENS ? state : editing(tokens)

/** Adds a new value, writing the implied "×" so that what you see is what is computed. */
const append = (tokens: Token[], token: Token): Token[] =>
  endsWithValue(tokens) ? [...tokens, times, token] : [...tokens, token]

export function inputDigit(state: CalculatorState, digit: string): CalculatorState {
  if (!/^\d$/.test(digit)) return state
  const tokens = state.answer === null ? state.tokens : []
  const last = tokens.at(-1)
  if (last?.type !== 'num') return update(state, append(tokens, { type: 'num', text: digit }))
  const replace = last.exact !== undefined || last.text === '0'
  if (!replace && last.text.replace('.', '').length >= MAX_DIGITS) return state
  return editing([...tokens.slice(0, -1), { type: 'num', text: replace ? digit : last.text + digit }])
}

export function inputDecimal(state: CalculatorState): CalculatorState {
  const tokens = state.answer === null ? state.tokens : []
  const last = tokens.at(-1)
  if (last?.type !== 'num' || last.exact !== undefined) {
    const start: Token = { type: 'num', text: '0.' }
    return update(state, last?.type === 'num' ? [...tokens.slice(0, -1), start] : append(tokens, start))
  }
  return last.text.includes('.') ? state : editing([...tokens.slice(0, -1), { type: 'num', text: `${last.text}.` }])
}

export function inputOperator(state: CalculatorState, value: Operator): CalculatorState {
  let tokens = continued(state)
  const token: Token = { type: 'op', value }
  if (tokens.length === 0) return editing(value === '−' ? [{ type: 'neg' }] : [{ type: 'num', text: '0' }, token])
  if (endsWithValue(tokens)) return update(state, [...tokens, token])
  if (tokens.at(-1)!.type === 'neg') {
    if (value === '−') return state
    tokens = tokens.slice(0, -1)
  }
  const last = tokens.at(-1)
  if (!last || last.type === 'open') return value === '−' ? editing([...tokens, { type: 'neg' }]) : editing(tokens)
  // "5 × −3": a minus after ×, ÷ or ^ is a sign, not a new operator.
  if (last.type === 'op' && value === '−' && ['×', '÷', '^'].includes(last.value)) return update(state, [...tokens, { type: 'neg' }])
  return editing([...tokens.slice(0, -1), token])
}

export function openParenthesis(state: CalculatorState): CalculatorState {
  const tokens = state.answer === null ? state.tokens : []
  return update(state, append(tokens, { type: 'open' }))
}

export function closeParenthesis(state: CalculatorState): CalculatorState {
  if (state.answer !== null || openParentheses(state.tokens) === 0 || !endsWithValue(state.tokens)) return state
  return update(state, [...state.tokens, { type: 'close' }])
}

/** The single "( )" key: closes when there is something to close, opens otherwise. */
export const toggleParenthesis = (state: CalculatorState): CalculatorState =>
  state.answer === null && openParentheses(state.tokens) > 0 && endsWithValue(state.tokens)
    ? closeParenthesis(state)
    : openParenthesis(state)

export function inputConstant(state: CalculatorState, name: Constant): CalculatorState {
  const tokens = state.answer === null ? state.tokens : []
  return update(state, append(tokens, { type: 'const', name }))
}

/** Puts an earlier result into the expression, replacing the number being typed. */
export function recall(state: CalculatorState, value: number): CalculatorState {
  if (!Number.isFinite(value)) return state
  let tokens = state.answer === null ? state.tokens : []
  if (tokens.at(-1)?.type === 'num') tokens = tokens.slice(0, -1)
  return update(state, append(tokens, valueToken(value)))
}

/** Index where the last value starts: a number, a constant or a whole bracketed group. */
function valueStart(tokens: Token[]): number {
  let index = tokens.length - 1
  while (tokens[index]?.type === 'post') index--
  if (tokens[index]?.type !== 'close') return index
  for (let depth = 0; index >= 0; index--) {
    if (tokens[index].type === 'close') depth++
    if (tokens[index].type === 'open' && --depth === 0) break
  }
  return index
}

/** "30" then "sin" and "sin" then "30" both give sin(30). */
export function inputFunction(state: CalculatorState, fn: MathFunction): CalculatorState {
  const tokens = continued(state)
  if (!endsWithValue(tokens)) return update(state, [...tokens, { type: 'open', fn }])
  let start = valueStart(tokens)
  const value = tokens.slice(start)
  const first = value[0]
  const isGroup = first.type === 'open' && !first.fn && value.at(-1)!.type === 'close'
  // "−4" then "√" asks for √(−4), so a sign typed before the number goes inside.
  const signed = tokens[start - 1]?.type === 'neg'
  if (signed) start--
  const argument = tokens.slice(start)
  const wrapped: Token[] = isGroup && !signed
    ? [{ type: 'open', fn }, ...argument.slice(1)]
    : [{ type: 'open', fn }, ...argument, { type: 'close' }]
  return update(state, [...tokens.slice(0, start), ...wrapped])
}

export function inputPostfix(state: CalculatorState, value: Postfix): CalculatorState {
  const tokens = continued(state)
  return endsWithValue(tokens) ? update(state, [...tokens, { type: 'post', value }]) : state
}

export function toggleSign(state: CalculatorState): CalculatorState {
  const tokens = continued(state)
  if (!endsWithValue(tokens)) {
    return update(state, tokens.at(-1)?.type === 'neg' ? tokens.slice(0, -1) : [...tokens, { type: 'neg' }])
  }
  const start = valueStart(tokens)
  if (tokens[start - 1]?.type === 'neg') return editing([...tokens.slice(0, start - 1), ...tokens.slice(start)])
  const value = tokens[start]
  if (value.type === 'num' && value.exact !== undefined && value.exact < 0) {
    return editing([...tokens.slice(0, start), valueToken(-value.exact), ...tokens.slice(start + 1)])
  }
  return update(state, [...tokens.slice(0, start), { type: 'neg' }, ...tokens.slice(start)])
}

export function backspace(state: CalculatorState): CalculatorState {
  // After "=" (or an error) the first press goes back to editing the calculation.
  if (state.answer !== null || state.error) return editing(state.tokens)
  const last = state.tokens.at(-1)
  if (!last) return state
  const rest = state.tokens.slice(0, -1)
  if (last.type !== 'num' || last.exact !== undefined || last.text.length === 1) return editing(rest)
  return editing([...rest, { type: 'num', text: last.text.slice(0, -1) }])
}

/** Removes the whole last number (or symbol), keeping the rest of the expression. */
export function clearEntry(state: CalculatorState): CalculatorState {
  return state.answer !== null ? createInitialState() : editing(state.tokens.slice(0, -1))
}

export const allClear = createInitialState

export function evaluate(state: CalculatorState, angle: AngleMode = 'deg'): CalculatorState {
  if (state.answer !== null) return state
  const tokens = complete(state.tokens)
  if (tokens.length === 0) return state
  const outcome = solve(tokens, angle)
  // On an error the expression stays as typed, so it can be corrected.
  return 'error' in outcome ? { ...state, error: outcome.error } : { tokens, answer: outcome.value, error: null }
}

/** The result so far, or null when there is nothing worth showing yet. */
export function preview(state: CalculatorState, angle: AngleMode = 'deg'): number | null {
  if (state.answer !== null || state.error) return null
  const tokens = complete(state.tokens)
  if (tokens.every((token) => token.type === 'num' || token.type === 'neg')) return null
  const outcome = solve(tokens, angle)
  return 'value' in outcome ? outcome.value : null
}

/** The number the screen stands for: the answer, or what the expression is worth so far. */
export function currentValue(state: CalculatorState, angle: AngleMode = 'deg'): number | null {
  if (state.answer !== null) return state.answer
  const tokens = complete(state.tokens)
  if (state.error || tokens.length === 0) return null
  const outcome = solve(tokens, angle)
  return 'value' in outcome ? outcome.value : null
}

/** M+ and M−. Returns null when the total would be too large to hold. */
export function addToMemory(memory: number | null, amount: number): number | null {
  const total = (memory ?? 0) + amount
  if (!Number.isFinite(total)) return null
  // The same binary rounding noise the expression evaluator treats as zero.
  return Math.abs(total) <= Math.max(Math.abs(memory ?? 0), Math.abs(amount)) * 1e-15 ? 0 : total
}

/** True when "=" has a calculation to record, not just a lone number. */
export const isCalculation = (state: CalculatorState): boolean =>
  complete(state.tokens).some((token) => token.type !== 'num' && token.type !== 'neg')
