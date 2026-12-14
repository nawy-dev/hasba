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
})
