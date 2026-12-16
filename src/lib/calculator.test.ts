import { describe, expect, it } from 'vitest'
import {
  addToMemory, backspace, currentValue, closeParenthesis, createInitialState, evaluate, inputConstant, inputDecimal, inputDigit,
  inputFunction, inputOperator, inputPostfix, openParenthesis, preview, recall, toggleParenthesis, toggleSign,
  type AngleMode, type CalculatorState, type MathFunction, type Operator, type Postfix,
} from './calculator'
import { formatNumber, formatTokens } from './expression'
import { formatForScreen, toLatinDigits } from './format'

const operators: Record<string, Operator> = { '+': '+', '-': '−', '*': '×', '/': '÷', '^': '^' }

/** Presses keys written as text, e.g. "2+3*4" or "sin(30)". */
function press(text: string, state = createInitialState()): CalculatorState {
  for (const [key] of text.matchAll(/sin|cos|tan|ln|log|sqr|inv|pi|./g)) {
    if (/\d/.test(key)) state = inputDigit(state, key)
    else if (key === '.') state = inputDecimal(state)
    else if (key in operators) state = inputOperator(state, operators[key])
    else if (key === '(') state = openParenthesis(state)
    else if (key === ')') state = closeParenthesis(state)
    else if (key === 'pi') state = inputConstant(state, 'π')
    else if (key === 'sqr') state = inputPostfix(state, '²')
    else if (key === 'inv') state = inputPostfix(state, '⁻¹')
    else if (key === '%' || key === '!') state = inputPostfix(state, key as Postfix)
    else if (key === '√') state = inputFunction(state, '√')
    else state = inputFunction(state, key as MathFunction)
  }
  return state
}

const result = (text: string, angle: AngleMode = 'deg') => {
  const state = evaluate(press(text), angle)
  return state.error ?? formatNumber(state.answer!)
}
const written = (state: CalculatorState) => formatTokens(state.tokens)

describe('order of operations', () => {
  it.each([
    ['2+3*4', '14'],
    ['2*3+4*5', '26'],
    ['20-12/4', '17'],
    ['100/5*2', '40'],
    ['10-4-3', '3'],
    ['(2+3)*4', '20'],
    ['2*(3+(4-1))', '12'],
    ['2^3^2', '512'],
    ['2*3^2', '18'],
    ['-3sqr', '-9'],
    ['(-3)sqr', '9'],
    ['5*-3', '-15'],
    ['2^-2', '0.25'],
    ['0^-0', '1'],
  ])('%s = %s', (keys, expected) => expect(result(keys)).toBe(expected))
})

describe('percentages', () => {
  it.each([
    ['200+10%', '220'],
    ['200-10%', '180'],
    ['100+50+10%', '165'],
    ['200*10%', '20'],
    ['200/10%', '2000'],
    ['50%', '0.5'],
    ['200+10%*2', '200.2'],
  ])('%s = %s', (keys, expected) => expect(result(keys)).toBe(expected))
})

describe('implied multiplication is written out', () => {
  it('adds × before brackets and constants', () => {
    expect(written(press('2(3)pi'))).toBe('2 × (3) × π')
  })
})

describe('functions', () => {
  it('works before or after the number', () => {
    expect(result('sin30)')).toBe('0.5')
    expect(result('30sin')).toBe('0.5')
    expect(written(press('(9+7)√'))).toBe('√(9 + 7)')
    expect(result('2+9√')).toBe('5')
  })

  it('handles factorials, inverses and radians', () => {
    expect(result('5!')).toBe('120')
    expect(result('4inv')).toBe('0.25')
    expect(result('cospi', 'rad')).toBe('-1')
    expect(result('sin180')).toBe('0')
  })
})

describe('errors keep the expression', () => {
  it.each([
    ['9/0', 'divide-by-zero'],
    ['0inv', 'divide-by-zero'],
    ['ln0', 'domain'],
    ['tan90', 'domain'],
    ['-1√', 'domain'],
    ['2.5!', 'domain'],
    ['171!', 'overflow'],
  ])('%s -> %s', (keys, reason) => expect(result(keys)).toBe(reason))

  it('can be fixed with backspace', () => {
    const failed = evaluate(press('8/0'))
    expect(written(failed)).toBe('8 ÷ 0')
    expect(formatNumber(evaluate(press('2', backspace(backspace(failed)))).answer!)).toBe('4')
  })
})

describe('editing', () => {
  it('finishes a half-typed expression', () => {
    const state = evaluate(press('2*(3+4'))
    expect(written(state)).toBe('2 × (3 + 4)')
    expect(state.answer).toBe(14)
    expect(evaluate(press('7+')).answer).toBe(7)
  })

  it('replaces a repeated operator', () => {
    expect(written(press('5+*'))).toBe('5 ×')
  })

  it('uses one key for both brackets', () => {
    let state = toggleParenthesis(createInitialState())
    state = press('1+2', state)
    expect(written(toggleParenthesis(state))).toBe('(1 + 2)')
  })

  it('toggles the sign of the last value', () => {
    expect(written(toggleSign(press('8-3')))).toBe('8 − −3')
    expect(written(toggleSign(toggleSign(press('8-3'))))).toBe('8 − 3')
  })

  it('continues from the answer at full precision', () => {
    const third = evaluate(press('1/3'))
    expect(formatNumber(evaluate(press('*3', third)).answer!)).toBe('1')
  })

  it('starts over when a digit follows an answer', () => {
    expect(written(press('5', evaluate(press('1+1'))))).toBe('5')
  })

  it('reuses an earlier result inside an expression', () => {
    expect(written(recall(press('10+'), 25))).toBe('10 + 25')
  })
})

describe('memory', () => {
  it('adds and subtracts without rounding noise', () => {
    expect(addToMemory(null, 5)).toBe(5)
    expect(addToMemory(addToMemory(0.1, 0.2), -0.3)).toBe(0)
    expect(addToMemory(Number.MAX_VALUE, Number.MAX_VALUE)).toBeNull()
  })

  it('takes what the screen stands for', () => {
    expect(currentValue(press('6*7'))).toBe(42)
    expect(currentValue(press('1/0'))).toBeNull()
    expect(currentValue(createInitialState())).toBeNull()
  })
})

describe('precision and preview', () => {
  it('hides binary rounding noise', () => {
    expect(result('0.1+0.2')).toBe('0.3')
    expect(result('100.1-100-0.1')).toBe('0')
    expect(result('123456789012345+0')).toBe('123456789012345')
  })

  it('previews only real calculations', () => {
    expect(preview(press('12'))).toBeNull()
    expect(preview(press('12*3'))).toBe(36)
    expect(preview(press('12/0'))).toBeNull()
  })

  it('groups thousands and switches digit style', () => {
    expect(formatForScreen('1234567.5', 'latin')).toBe('1,234,567.5')
    expect(formatForScreen('1200 × 3 =', 'arabic')).toBe('١٬٢٠٠ × ٣ =')
    expect(formatForScreen('1.5e+21', 'latin')).toBe('1.5e+21')
    expect(toLatinDigits('٤۵')).toBe('45')
  })
})
