import { describe, expect, it } from 'vitest'
import {
  applyPercent, applyScientific, backspace, chooseOperator, createInitialState, evaluate,
  inputConstant, inputDigit, preview,
} from './calculator'
import { formatForScreen, toLatinDigits } from './format'

const number = (value: string) => value.split('').reduce(inputDigit, createInitialState())

describe('typing after a computed value', () => {
  it('starts a new number instead of appending to it', () => {
    expect(inputDigit(inputConstant(createInitialState(), Math.PI), '2').display).toBe('2')
    expect(inputDigit(applyPercent(number('50')), '7').display).toBe('7')
    const inside = applyScientific(inputDigit(chooseOperator(number('2'), '+'), '9'), 'sqrt')
    expect(inputDigit(inside, '4').display).toBe('4')
    expect(backspace(inside).display).toBe('3')
  })
})

describe('errors', () => {
  it('names the reason and lets the next digit start over', () => {
    const state = evaluate(inputDigit(chooseOperator(number('9'), '÷'), '0'))
    expect(state.error).toBe('divide-by-zero')
    expect(inputDigit(state, '5').display).toBe('5')
  })

  it('stops a chain at the failing step', () => {
    const state = chooseOperator(inputDigit(chooseOperator(number('9'), '÷'), '0'), '+')
    expect(state.error).toBe('divide-by-zero')
    expect(state.pendingOperator).toBeNull()
  })
})

describe('precision and angles', () => {
  it('keeps every digit of a large whole number', () => {
    const state = chooseOperator(number('123456789012345'), '+')
    expect(evaluate(inputDigit(state, '0')).display).toBe('123456789012345')
  })

  it('supports radians and hides floating point noise', () => {
    expect(applyScientific(number('180'), 'sin').display).toBe('0')
    expect(applyScientific(inputConstant(createInitialState(), Math.PI), 'cos', 'rad').display).toBe('-1')
  })
})

describe('screen helpers', () => {
  it('previews the pending result', () => {
    expect(preview(inputDigit(chooseOperator(number('12'), '×'), '3'))).toBe('36')
    expect(preview(chooseOperator(number('12'), '×'))).toBeNull()
  })

  it('groups thousands and switches digit style', () => {
    expect(formatForScreen('1234567.5', 'latin')).toBe('1,234,567.5')
    expect(formatForScreen('1200 × 3 =', 'arabic')).toBe('١٬٢٠٠ × ٣ =')
    expect(formatForScreen('0.', 'arabic')).toBe('٠٫')
    expect(toLatinDigits('٤۵')).toBe('45')
  })
})
