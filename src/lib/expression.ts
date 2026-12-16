import Decimal from 'decimal.js'

/**
 * The calculator's arithmetic. An expression is a list of tokens, evaluated with the
 * usual order of operations, from the tightest binding to the loosest:
 *   1. parentheses and functions
 *   2. postfix: %  ²  ⁻¹  !
 *   3. powers (right to left, so 2^3^2 = 2^9)
 *   4. a leading minus (so −2² = −4)
 *   5. × and ÷ (left to right)
 *   6. + and − (left to right)
 */
export type Operator = '+' | '−' | '×' | '÷' | '^'
export type Postfix = '%' | '²' | '⁻¹' | '!'
export type MathFunction = 'sin' | 'cos' | 'tan' | 'ln' | 'log' | '√'
export type Constant = 'π' | 'e'
export type AngleMode = 'deg' | 'rad'
export type CalculatorError = 'divide-by-zero' | 'domain' | 'overflow'

export type Token =
  /** `exact` keeps full precision for a value that came from an earlier calculation. */
  | { type: 'num'; text: string; exact?: number }
  | { type: 'const'; name: Constant }
  | { type: 'op'; value: Operator }
  | { type: 'neg' }
  | { type: 'open'; fn?: MathFunction }
  | { type: 'close' }
  | { type: 'post'; value: Postfix }

class MathError extends Error {
  constructor(readonly reason: CalculatorError) { super(reason) }
}

export const formatNumber = (value: number): string => {
  if (Object.is(value, -0)) return '0'
  // Whole numbers that a double holds exactly must not be rounded away.
  if (Number.isSafeInteger(value)) return String(value)
  return String(Number.parseFloat(value.toPrecision(12)))
}

export const endsWithValue = (tokens: Token[]): boolean =>
  ['num', 'const', 'close', 'post'].includes(tokens.at(-1)?.type ?? '')

export const openParentheses = (tokens: Token[]): number =>
  tokens.reduce((depth, token) => depth + (token.type === 'open' ? 1 : token.type === 'close' ? -1 : 0), 0)

/** Drops a dangling operator or "(" and closes what is still open, so "2 × (3 +" reads as "2 × (3)". */
export function complete(tokens: Token[]): Token[] {
  const result = [...tokens]
  while (result.length && ['op', 'neg', 'open'].includes(result.at(-1)!.type)) result.pop()
  for (let depth = openParentheses(result); depth > 0; depth--) result.push({ type: 'close' })
  return result
}

export function formatTokens(tokens: Token[]): string {
  return tokens.map((token, index) => {
    switch (token.type) {
      case 'num': {
        if (!token.text.startsWith('-')) return token.text
        const next = tokens[index + 1]
        const negative = `−${token.text.slice(1)}`
        // Without brackets "−5²" would read as −25.
        return next?.type === 'post' || (next?.type === 'op' && next.value === '^') ? `(${negative})` : negative
      }
      case 'const': return token.name
      case 'op': return token.value === '^' ? '^' : ` ${token.value} `
      case 'neg': return '−'
      case 'open': return `${token.fn ?? ''}(`
      case 'close': return ')'
      case 'post': return token.value
    }
  }).join('').trimEnd()
}

/**
 * Arithmetic is done in decimal, not binary, so 0.1 + 0.2 is exactly 0.3. 32 digits is far more than
 * the 12 that are shown, and a limit on the exponent turns runaway powers into an "overflow" error.
 */
const D = Decimal.clone({ precision: 32, rounding: Decimal.ROUND_HALF_EVEN, maxE: 1000 })
const PI = D.acos(-1)
const E = D.exp(1)

const finite = (value: Decimal): Decimal => {
  if (value.isNaN()) throw new MathError('domain')
  if (!value.isFinite()) throw new MathError('overflow')
  return value
}

// sin(180°) is a hair above zero after rounding; show it as the zero it is.
const snapToZero = (value: Decimal): Decimal => value.abs().lt(1e-12) ? new D(0) : value

const applyFunction = (fn: MathFunction, value: Decimal, angle: AngleMode): Decimal => {
  const radians = angle === 'deg' ? value.times(PI).div(180) : value
  switch (fn) {
    case 'sin': return snapToZero(radians.sin())
    case 'cos': return snapToZero(radians.cos())
    case 'tan': return radians.cos().abs().lt(1e-12) ? new D(NaN) : snapToZero(radians.tan())
    case 'ln': return value.gt(0) ? value.ln() : new D(NaN)
    case 'log': return value.gt(0) ? value.log() : new D(NaN)
    case '√': return value.sqrt()
  }
}

const factorial = (value: Decimal): Decimal => {
  if (value.isNegative() || !value.isInteger()) throw new MathError('domain')
  if (value.gt(170)) throw new MathError('overflow')
  let result = new D(1)
  for (let n = 2; value.gte(n); n++) result = result.times(n)
  return result
}

/** A value, and whether it was written as a lone percentage such as "10%". */
type Term = { value: Decimal; percent: boolean }
const term = (value: Decimal): Term => ({ value: finite(value), percent: false })

/** Evaluates a complete expression (see `complete`). Throws through `solve`. */
function parse(tokens: Token[], angle: AngleMode): Decimal {
  let position = 0
  const peek = () => tokens[position]
  const operator = (...values: Operator[]): Operator | null => {
    const token = peek()
    if (token?.type !== 'op' || !values.includes(token.value)) return null
    position++
    return token.value
  }

  const sum = (): Decimal => {
    let total = product().value
    let scale = total.abs()
    for (let op = operator('+', '−'); op; op = operator('+', '−')) {
      const next = product()
      // "200 + 10%" means 10% of 200, as on a phone or shop calculator.
      const amount = next.percent ? total.times(next.value) : next.value
      scale = Decimal.max(scale, amount.abs())
      total = finite(op === '+' ? total.plus(amount) : total.minus(amount))
      // 1/3 × 3 − 1 leaves a trace of the 32nd digit; next to the operands it is zero.
      if (total.abs().lte(scale.times(1e-15))) total = new D(0)
    }
    return total
  }

  const product = (): Term => {
    let left = signed()
    for (let op = operator('×', '÷'); op; op = operator('×', '÷')) {
      const right = signed().value
      if (op === '÷' && right.isZero()) throw new MathError('divide-by-zero')
      left = term(op === '×' ? left.value.times(right) : left.value.div(right))
    }
    return left
  }

  const signed = (): Term => {
    if (peek()?.type !== 'neg') return power()
    position++
    const inner = signed()
    return { value: inner.value.neg(), percent: inner.percent }
  }

  const power = (): Term => {
    const base = postfixed()
    if (!operator('^')) return base
    const exponent = signed().value
    // 0^-0 is 0^0 = 1: a negative zero is not a negative exponent.
    if (base.value.isZero() && exponent.lt(0)) throw new MathError('divide-by-zero')
    return term(base.value.pow(exponent))
  }

  const postfixed = (): Term => {
    let current = term(primary())
    for (let token = peek(); token?.type === 'post'; token = peek()) {
      position++
      if (token.value === '%') current = { value: current.value.div(100), percent: true }
      else if (token.value === '²') current = term(current.value.pow(2))
      else if (token.value === '!') current = term(factorial(current.value))
      else {
        if (current.value.isZero()) throw new MathError('divide-by-zero')
        current = term(new D(1).div(current.value))
      }
    }
    return current
  }

  const primary = (): Decimal => {
    const token = tokens[position++]
    if (token?.type === 'num') return new D(token.exact ?? token.text)
    if (token?.type === 'const') return token.name === 'π' ? PI : E
    if (token?.type === 'open') {
      const inner = sum()
      position++ // the closing parenthesis
      return token.fn ? applyFunction(token.fn, inner, angle) : inner
    }
    throw new MathError('domain')
  }

  return sum()
}

export function solve(tokens: Token[], angle: AngleMode): { value: number } | { error: CalculatorError } {
  try {
    const value = parse(tokens, angle).toNumber()
    return Number.isFinite(value) ? { value } : { error: 'overflow' }
  } catch (error) {
    if (error instanceof MathError) return { error: error.reason }
    throw error
  }
}
