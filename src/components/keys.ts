import type { Operator, ScientificFunction } from '../lib/calculator'

export type Action =
  | { type: 'digit'; value: string }
  | { type: 'decimal' }
  | { type: 'operator'; value: Operator }
  | { type: 'percent' }
  | { type: 'sign' }
  | { type: 'backspace' }
  | { type: 'clear' }
  | { type: 'allClear' }
  | { type: 'equals' }
  | { type: 'scientific'; value: ScientificFunction }
  | { type: 'constant'; value: number }
  | { type: 'recall'; value: string }

export type Key = { id: string; label: string; aria: string; action: Action; kind?: 'utility' | 'operator' | 'equals' | 'clear' }

const digit = (value: string, aria: string): Key => ({ id: value, label: value, aria, action: { type: 'digit', value } })
const operator = (value: Operator, aria: string): Key => ({ id: value, label: value, aria, action: { type: 'operator', value }, kind: 'operator' })

export const keys: Key[] = [
  { id: 'all-clear', label: 'C', aria: 'مسح الكل', action: { type: 'allClear' }, kind: 'clear' },
  { id: 'backspace', label: '⌫', aria: 'حذف الرقم الأخير', action: { type: 'backspace' }, kind: 'utility' },
  { id: 'percent', label: '%', aria: 'نسبة مئوية', action: { type: 'percent' }, kind: 'utility' },
  operator('÷', 'قسمة'),
  digit('7', 'سبعة'), digit('8', 'ثمانية'), digit('9', 'تسعة'), operator('×', 'ضرب'),
  digit('4', 'أربعة'), digit('5', 'خمسة'), digit('6', 'ستة'), operator('−', 'طرح'),
  digit('1', 'واحد'), digit('2', 'اثنان'), digit('3', 'ثلاثة'), operator('+', 'جمع'),
  { id: 'sign', label: '±', aria: 'تغيير الإشارة', action: { type: 'sign' }, kind: 'utility' },
  digit('0', 'صفر'),
  { id: 'decimal', label: '.', aria: 'فاصلة عشرية', action: { type: 'decimal' } },
  { id: 'equals', label: '=', aria: 'يساوي', action: { type: 'equals' }, kind: 'equals' },
]

const fn = (value: ScientificFunction, label: string, aria: string): Key => ({ id: value, label, aria, action: { type: 'scientific', value } })

export const scientificKeys = (degrees: boolean): Key[] => [
  fn('sin', degrees ? 'sin°' : 'sin', 'جيب الزاوية'),
  fn('cos', degrees ? 'cos°' : 'cos', 'جيب التمام'),
  fn('tan', degrees ? 'tan°' : 'tan', 'ظل الزاوية'),
  fn('sqrt', '√', 'الجذر التربيعي'),
  fn('square', 'x²', 'التربيع'),
  fn('ln', 'ln', 'اللوغاريتم الطبيعي'),
  fn('log', 'log', 'اللوغاريتم العشري'),
  fn('inverse', '1/x', 'المقلوب'),
  { id: 'pi', label: 'π', aria: 'باي', action: { type: 'constant', value: Math.PI } },
  { id: 'e', label: 'e', aria: 'ثابت أويلر', action: { type: 'constant', value: Math.E } },
]

/** Maps a physical keyboard key (digits already converted to 0-9) to a key id. */
export const keyIdFor = (key: string): string | undefined => {
  if (/^\d$/.test(key)) return key
  const map: Record<string, string> = {
    '+': '+', '-': '−', '*': '×', '×': '×', x: '×', '/': '÷', '÷': '÷',
    Enter: 'equals', '=': 'equals', '.': 'decimal', ',': 'decimal', '٫': 'decimal',
    Backspace: 'backspace', Escape: 'all-clear', '%': 'percent', '٪': 'percent', n: 'sign',
  }
  return map[key]
}
