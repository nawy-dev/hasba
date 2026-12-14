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

const finite = (value: number): number => {
  if (Number.isNaN(value)) throw new MathError('domain')
  if (!Number.isFinite(value)) throw new MathError('overflow')
  return value
}

// sin(180°) is 1.2e-16 in floating point; show it as the zero it is.
const snapToZero = (value: number): number => Math.abs(value) < 1e-12 ? 0 : value

const applyFunction = (fn: MathFunction, value: number, angle: AngleMode): number => {
  const radians = angle === 'deg' ? value * Math.PI / 180 : value
  switch (fn) {
    case 'sin': return snapToZero(Math.sin(radians))
    case 'cos': return snapToZero(Math.cos(radians))
    case 'tan': return Math.abs(Math.cos(radians)) < 1e-12 ? Number.NaN : snapToZero(Math.tan(radians))
    case 'ln': return value > 0 ? Math.log(value) : Number.NaN
    case 'log': return value > 0 ? Math.log10(value) : Number.NaN
    case '√': return Math.sqrt(value)
  }
}

const factorial = (value: number): number => {
  if (value < 0 || !Number.isInteger(value)) throw new MathError('domain')
  if (value > 170) throw new MathError('overflow')
  let result = 1
  for (let n = 2; n <= value; n++) result *= n
  return result
}

/** A value, and whether it was written as a lone percentage such as "10%". */
type Term = { value: number; percent: boolean }
const term = (value: number): Term => ({ value: finite(value), percent: false })

/** Evaluates a complete expression (see `complete`). Throws through `solve`. */
function parse(tokens: Token[], angle: AngleMode): number {
  let position = 0
  const peek = () => tokens[position]
  const operator = (...values: Operator[]): Operator | null => {
    const token = peek()
    if (token?.type !== 'op' || !values.includes(token.value)) return null
    position++
    return token.value
  }

  const sum = (): number => {
    let total = product().value
    let scale = Math.abs(total)
    for (let op = operator('+', '−'); op; op = operator('+', '−')) {
      const next = product()
      // "200 + 10%" means 10% of 200, as on a phone or shop calculator.
      const amount = next.percent ? total * next.value : next.value
      scale = Math.max(scale, Math.abs(amount))
      total = finite(op === '+' ? total + amount : total - amount)
      // 0.1 + 0.2 − 0.3 leaves binary rounding noise; it is zero.
      if (Math.abs(total) <= scale * 1e-15) total = 0
    }
    return total
  }

  const product = (): Term => {
    let left = signed()
    for (let op = operator('×', '÷'); op; op = operator('×', '÷')) {
      const right = signed().value
      if (op === '÷' && right === 0) throw new MathError('divide-by-zero')
      left = term(op === '×' ? left.value * right : left.value / right)
    }
    return left
  }

  const signed = (): Term => {
    if (peek()?.type !== 'neg') return power()
    position++
    const inner = signed()
    return { value: -inner.value, percent: inner.percent }
  }

  const power = (): Term => {
    const base = postfixed()
    if (!operator('^')) return base
    const exponent = signed().value
    if (base.value === 0 && exponent < 0) throw new MathError('divide-by-zero')
    return term(base.value ** exponent)
  }

  const postfixed = (): Term => {
    let current = term(primary())
    for (let token = peek(); token?.type === 'post'; token = peek()) {
      position++
      if (token.value === '%') current = { value: current.value / 100, percent: true }
      else if (token.value === '²') current = term(current.value ** 2)
      else if (token.value === '!') current = term(factorial(current.value))
      else {
        if (current.value === 0) throw new MathError('divide-by-zero')
        current = term(1 / current.value)
      }
    }
    return current
  }

  const primary = (): number => {
    const token = tokens[position++]
    if (token?.type === 'num') return token.exact ?? Number(token.text)
    if (token?.type === 'const') return token.name === 'π' ? Math.PI : Math.E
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
    return { value: parse(tokens, angle) }
  } catch (error) {
    if (error instanceof MathError) return { error: error.reason }
    throw error
  }
}
