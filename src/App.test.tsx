import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'

const type = (...keys: string[]) => keys.forEach((key) => fireEvent.keyDown(document.body, { key }))
const result = () => document.querySelector('.result')?.textContent
const history = () => JSON.parse(localStorage.getItem('nawy-calc-history') ?? '[]') as { result: string }[]

describe('calculator screen', () => {
  beforeEach(() => localStorage.clear())
  afterEach(cleanup)

  it('saves calculations made from the keyboard', () => {
    render(<App />)
    type('1', '2', '*', '3', 'Enter')
    expect(result()).toBe('36')
    expect(history()).toHaveLength(1)
  })

  it('accepts Arabic keyboard digits', () => {
    render(<App />)
    type('٤', '٫', '٥', '+', '۱', '=')
    expect(result()).toBe('5.5')
  })

  it('leaves browser shortcuts alone', () => {
    render(<App />)
    type('8')
    expect(fireEvent.keyDown(document.body, { key: '-', ctrlKey: true })).toBe(true)
    expect(result()).toBe('8')
  })

  it('lets Enter activate a focused control', () => {
    render(<App />)
    const theme = screen.getByRole('button', { name: /الوضع/ })
    expect(fireEvent.keyDown(theme, { key: 'Enter' })).toBe(true)
  })

  it('explains a division by zero and keeps it out of history', () => {
    render(<App />)
    type('9', '/', '0', 'Enter')
    expect(screen.getByText('لا يمكن القسمة على صفر')).toBeTruthy()
    expect(history()).toHaveLength(0)
  })

  it('reuses an earlier result and can undo clearing history', () => {
    render(<App />)
    type('6', '*', '7', 'Enter', 'Escape')
    fireEvent.click(screen.getByRole('button', { name: 'فتح سجل العمليات' }))
    fireEvent.click(screen.getByRole('button', { name: 'مسح السجل' }))
    expect(history()).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'استرجاع السجل الممسوح' }))
    expect(history()).toHaveLength(1)
    fireEvent.click(screen.getByRole('dialog').querySelector('.history-item')!)
    expect(result()).toBe('42')
    expect(screen.queryByRole('dialog', { hidden: false })?.classList.contains('open')).not.toBe(true)
  })

  it('follows the order of operations and brackets typed on the keyboard', () => {
    render(<App />)
    type('2', '+', '3', '*', '4', 'Enter')
    expect(result()).toBe('14')
    type('Escape', '(', '2', '+', '3', ')', '*', '4', 'Enter')
    expect(result()).toBe('20')
    expect(document.querySelector('.above')?.textContent).toBe('(2 + 3) × 4 =')
  })

  it('evaluates a pasted expression and rejects pasted words', () => {
    render(<App />)
    const paste = (text: string) => fireEvent.paste(window, { clipboardData: { getData: () => text } })
    paste('1,250 × 2 + 2,5')
    expect(screen.getByTestId('preview').textContent).toBe('= 2,502.5')
    paste('hello')
    expect(result()).toBe('1,250 × 2 + 2.5')
  })
})

describe('memory', () => {
  beforeEach(() => localStorage.clear())
  afterEach(cleanup)
  const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

  it('keeps a running total and recalls it', () => {
    render(<App />)
    tap('علمية')
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'استرجاع الذاكرة' }).disabled).toBe(true)
    type('5', '0', '*', '2')
    tap('إضافة إلى الذاكرة')
    type('3', '0')
    tap('طرح من الذاكرة')
    expect(screen.getByLabelText('الذاكرة').textContent).toBe('M 70')
    type('Escape', '1', '+')
    tap('استرجاع الذاكرة')
    expect(screen.getByTestId('preview').textContent).toBe('= 71')
    tap('مسح الذاكرة')
    expect(screen.queryByLabelText('الذاكرة')).toBeNull()
  })
})

describe('web layout', () => {
  beforeEach(() => {
    localStorage.clear()
    window.matchMedia = ((query: string) => ({
      matches: query.includes('min-width'), media: query, addEventListener: () => {}, removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia
  })
  afterEach(() => {
    cleanup()
    Reflect.deleteProperty(window, 'matchMedia')
  })

  it('shows functions and history beside the keypad without toggles', () => {
    render(<App />)
    expect(screen.getByRole('group', { name: 'الدوال العلمية' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'علمية' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'فتح سجل العمليات' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'المضروب' }))
    fireEvent.click(screen.getByRole('button', { name: 'خمسة' }))
    fireEvent.click(screen.getByRole('button', { name: 'المضروب' }))
    expect(screen.getByTestId('preview').textContent).toBe('= 120')
  })
})
