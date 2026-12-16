import { all, create } from 'mathjs'
import { describe, expect, it } from 'vitest'
import { solve, type AngleMode, type MathFunction, type Operator, type Token } from './expression'

/**
 * Differential test: random expressions go to our evaluator and to math.js (Apache-2.0), a widely used
 * library that follows the same precedence rules. Percentages are left out on purpose, because
 * "200 + 10%" means 220 here (as on a shop calculator) but 200.1 in math.js.
 */
type Piece = { tokens: Token[]; text: string }

/** mulberry32: a tiny seeded generator, so a failure can be replayed. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const operators: [Operator, string][] = [['+', '+'], ['−', '-'], ['×', '*'], ['÷', '/']]
const functions: [MathFunction, (inner: string) => string][] = [
  ['sin', (x) => `sin((${x}) deg)`], ['cos', (x) => `cos((${x}) deg)`],
  ['ln', (x) => `log(${x})`], ['log', (x) => `log10(${x})`], ['√', (x) => `sqrt(${x})`],
]

function generate(rand: () => number, depth: number): Piece {
  const pick = <T,>(list: T[]): T => list[Math.floor(rand() * list.length)]
  const number = (): Piece => {
    const text = pick(['0', '1', '2', '3', '5', '7', '10', '12', '25', '100', '0.5', '1.5', '2.25', '0.1', '0.2', '0.3', '3.14'])
    return { tokens: [{ type: 'num', text }], text }
  }
  const group = (): Piece => {
    const inner = generate(rand, depth - 1)
    return { tokens: [{ type: 'open' }, ...inner.tokens, { type: 'close' }], text: `(${inner.text})` }
  }
  const atom = (): Piece => {
    const roll = rand()
    if (depth <= 0 || roll < 0.45) return number()
    if (roll < 0.65) return group()
    if (roll < 0.8) {
      const [fn, write] = pick(functions)
      const inner = generate(rand, depth - 1)
      return { tokens: [{ type: 'open', fn }, ...inner.tokens, { type: 'close' }], text: write(inner.text) }
    }
    if (roll < 0.9) {
      const base = rand() < 0.5 ? number() : group()
      const negative = rand() < 0.25
      const exponent = String(Math.floor(rand() * 4))
      return {
        tokens: [...base.tokens, { type: 'op', value: '^' }, ...(negative ? [{ type: 'neg' as const }] : []), { type: 'num', text: exponent }],
        text: `${base.text}^${negative ? '-' : ''}${exponent}`,
      }
    }
    const n = String(Math.floor(rand() * 11))
    return { tokens: [{ type: 'num', text: n }, { type: 'post', value: '!' }], text: `${n}!` }
  }
  const signedAtom = (): Piece => {
    const piece = atom()
    return rand() < 0.15 ? { tokens: [{ type: 'neg' }, ...piece.tokens], text: `-${piece.text}` } : piece
  }

  // A flat chain such as "2 + 3 × (4 − 1) ÷ 5" is what tests precedence and left-to-right order.
  let result = signedAtom()
  for (let count = Math.floor(rand() * 4); count > 0; count--) {
    const [op, symbol] = pick(operators)
    const next = signedAtom()
    result = { tokens: [...result.tokens, { type: 'op', value: op }, ...next.tokens], text: `${result.text} ${symbol} ${next.text}` }
  }
  return result
}

/**
 * math.js follows IEEE: 1/0 is Infinity, and the next operation can swallow it (1 / (1/0) = 0).
 * A calculator must refuse the division itself, so the reference refuses it too.
 *
 * It also computes in binary, so something that is exactly zero for us (3 × 0.1 ÷ 0.3 − 1, or
 * sin of a multiple of 360°) is 1e-16 for it. A value that close to zero, or an angle too large
 * for a double to hold, is "unreliable" and the case is skipped rather than judged.
 */
class Unreliable extends Error {}
const math = create(all)
const refuse = (reason: string): never => { throw new Error(reason) }
const NEAR_ZERO = 1e-11
const nonZero = (x: number): number => x !== 0 && Math.abs(x) < NEAR_ZERO ? (() => { throw new Unreliable() })() : x
/** A sum or difference that cancels to almost nothing: for us exactly zero, for a double just noise. */
const settled = (result: number, a: number, b: number): number => {
  if (result !== 0 && Math.abs(result) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b))) throw new Unreliable()
  return result
}
/** sin or cos that lands within 1e-9 of zero: an exact zero for us, rounding noise for a double. */
const trigonometric = (result: number): number => {
  if (result !== 0 && Math.abs(result) < 1e-9) throw new Unreliable()
  return result
}
const radians = (angle: unknown): number => {
  const unit = angle as { toNumber?: (unit: string) => number }
  const value = typeof unit.toNumber === 'function' ? unit.toNumber('rad') : (angle as number)
  if (Math.abs(value) > 1e3) throw new Unreliable()
  return value
}
math.import({
  divide: (a: number, b: number) => b === 0 ? refuse('division by zero') : a / nonZero(b),
  log: (x: number) => nonZero(x) > 0 ? Math.log(x) : refuse('log of a non-positive number'),
  log10: (x: number) => nonZero(x) > 0 ? Math.log10(x) : refuse('log of a non-positive number'),
  sqrt: (x: number) => nonZero(x) >= 0 ? Math.sqrt(x) : refuse('root of a negative number'),
  pow: (a: number, b: number) => a === 0 && b < 0 ? refuse('division by zero') : nonZero(a) ** b,
  sin: (angle: unknown) => trigonometric(Math.sin(radians(angle))),
  cos: (angle: unknown) => trigonometric(Math.cos(radians(angle))),
  add: (a: number, b: number) => settled(a + b, a, b),
  subtract: (a: number, b: number) => settled(a - b, a, b),
}, { override: true })

/** A number, "refused" for what a calculator rejects, or "unreliable" when doubles cannot judge it. */
function reference(text: string): number | 'refused' | 'unreliable' {
  try {
    const value: unknown = math.evaluate(text)
    // Complex results (such as √−4) and infinities are errors for a calculator.
    return typeof value === 'number' && Number.isFinite(value) ? value : 'refused'
  } catch (error) {
    return error instanceof Unreliable ? 'unreliable' : 'refused'
  }
}

describe('agrees with math.js', () => {
  it('on 4000 random expressions', () => {
    const rand = random(Number(import.meta.env.VITE_ORACLE_SEED ?? 20261215))
    const mismatches: string[] = []
    let compared = 0
    let skipped = 0
    for (let index = 0; index < 4000; index++) {
      const { tokens, text } = generate(rand, 3)
      const expected = reference(text)
      if (expected === 'unreliable') { skipped++; continue }
      const actual = solve(tokens, 'deg')
      if (expected === 'refused') {
        if ('value' in actual) mismatches.push(`${text}: math.js refuses, we gave ${actual.value}`)
        compared++
        continue
      }
      if ('error' in actual) {
        mismatches.push(`${text}: math.js gave ${expected}, we gave ${actual.error}`)
        continue
      }
      // Results this large come from dividing by almost nothing, where a double has no digits left.
      // One such case, checked with 60-digit mpmath: ours -14704927155.80119 (correct), math.js -14704926960.18.
      if (Math.abs(expected) > 1e8) continue
      compared++
      const tolerance = 1e-9 * Math.max(1, Math.abs(expected))
      if (Math.abs(actual.value - expected) > tolerance) mismatches.push(`${text}: math.js ${expected}, ours ${actual.value}`)
    }
    // Skipping must stay the exception, or the test would prove nothing.
    expect(skipped).toBeLessThan(1000)
    expect(mismatches.slice(0, 15)).toEqual([])
    // Guards against a generator that quietly produces only errors.
    expect(compared).toBeGreaterThan(2000)
  })

  it.each<[string, string, AngleMode]>([
    ['tan(45 deg)', 'tan45', 'deg'],
    ['tan(1)', 'tan1', 'rad'],
    ['sin(pi / 6)', 'sinpi6', 'rad'],
  ])('on the trigonometric case %s', (text, _label, angle) => {
    const number = (value: string): Token => ({ type: 'num', text: value })
    const cases: Record<string, Token[]> = {
      tan45: [{ type: 'open', fn: 'tan' }, number('45'), { type: 'close' }],
      tan1: [{ type: 'open', fn: 'tan' }, number('1'), { type: 'close' }],
      sinpi6: [{ type: 'open', fn: 'sin' }, { type: 'const', name: 'π' }, { type: 'op', value: '÷' }, number('6'), { type: 'close' }],
    }
    const outcome = solve(cases[_label], angle)
    expect('value' in outcome && Math.abs(outcome.value - (math.evaluate(text) as number))).toBeLessThan(1e-9)
  })
})
