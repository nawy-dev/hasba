import type { Constant, MathFunction, Operator, Postfix } from '../lib/calculator'

export type Action =
  | { type: 'digit'; value: string }
  | { type: 'decimal' }
  | { type: 'operator'; value: Operator }
  | { type: 'bracket' }
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'postfix'; value: Postfix }
  | { type: 'function'; value: MathFunction }
  | { type: 'constant'; value: Constant }
  | { type: 'sign' }
  | { type: 'backspace' }
  | { type: 'clear' }
  | { type: 'allClear' }
  | { type: 'equals' }
  | { type: 'recall'; value: number }
  | { type: 'memory'; value: 'clear' | 'recall' | 'add' | 'subtract' }

export type Key = { id: string; label: string; aria: string; action: Action; kind?: 'utility' | 'operator' | 'equals' | 'clear' }

const digit = (value: string, aria: string): Key => ({ id: value, label: value, aria, action: { type: 'digit', value } })
const operator = (value: Operator, aria: string): Key => ({ id: value, label: value, aria, action: { type: 'operator', value }, kind: 'operator' })

export const keypad: Key[] = [
  { id: 'all-clear', label: 'C', aria: 'مسح الكل', action: { type: 'allClear' }, kind: 'clear' },
  { id: 'bracket', label: '( )', aria: 'قوس', action: { type: 'bracket' }, kind: 'utility' },
  { id: '%', label: '%', aria: 'نسبة مئوية', action: { type: 'postfix', value: '%' }, kind: 'utility' },
  operator('÷', 'قسمة'),
  digit('7', 'سبعة'), digit('8', 'ثمانية'), digit('9', 'تسعة'), operator('×', 'ضرب'),
  digit('4', 'أربعة'), digit('5', 'خمسة'), digit('6', 'ستة'), operator('−', 'طرح'),
  digit('1', 'واحد'), digit('2', 'اثنان'), digit('3', 'ثلاثة'), operator('+', 'جمع'),
  { id: 'sign', label: '±', aria: 'تغيير الإشارة', action: { type: 'sign' }, kind: 'utility' },
  digit('0', 'صفر'),
  { id: 'decimal', label: '.', aria: 'فاصلة عشرية', action: { type: 'decimal' } },
  { id: 'equals', label: '=', aria: 'يساوي', action: { type: 'equals' }, kind: 'equals' },
]

const fn = (value: MathFunction, aria: string): Key => ({ id: value, label: value, aria, action: { type: 'function', value } })
const postfix = (value: Postfix, label: string, aria: string): Key => ({ id: value, label, aria, action: { type: 'postfix', value } })
const constant = (value: Constant, aria: string): Key => ({ id: value, label: value, aria, action: { type: 'constant', value } })

const open: Key = { id: '(', label: '(', aria: 'فتح قوس', action: { type: 'open' } }
const close: Key = { id: ')', label: ')', aria: 'إغلاق قوس', action: { type: 'close' } }
const power: Key = { id: '^', label: 'xʸ', aria: 'أس', action: { type: 'operator', value: '^' } }
const sin = fn('sin', 'جيب الزاوية')
const cos = fn('cos', 'جيب التمام')
const tan = fn('tan', 'ظل الزاوية')
const ln = fn('ln', 'اللوغاريتم الطبيعي')
const log = fn('log', 'اللوغاريتم العشري')
const sqrt = fn('√', 'الجذر التربيعي')
const square = postfix('²', 'x²', 'التربيع')
const inverse = postfix('⁻¹', '1/x', 'المقلوب')
const factorial = postfix('!', 'n!', 'المضروب')
const pi = constant('π', 'باي')
const e = constant('e', 'ثابت أويلر')

const memory = (value: 'clear' | 'recall' | 'add' | 'subtract', label: string, aria: string): Key => ({ id: label, label, aria, action: { type: 'memory', value } })
export const memoryKeys: Key[] = [
  memory('clear', 'MC', 'مسح الذاكرة'),
  memory('recall', 'MR', 'استرجاع الذاكرة'),
  memory('add', 'M+', 'إضافة إلى الذاكرة'),
  memory('subtract', 'M−', 'طرح من الذاكرة'),
]

/** Phone: three rows of six that slide in above the keypad. */
export const phoneFunctions: Key[] = [sin, cos, tan, sqrt, square, power, ln, log, inverse, factorial, pi, e, open, close, ...memoryKeys]

/** Web: four columns beside the keypad. The angle switch and `memoryKeys` follow these. */
export const desktopFunctions: Key[] = [open, close, power, factorial, sin, cos, tan, sqrt, ln, log, square, inverse, pi, e]

const byId = new Map([...keypad, ...desktopFunctions].map((key) => [key.id, key]))

/** Maps a physical keyboard key (digits already converted to 0-9) to a calculator key. */
export const keyForKeyboard = (key: string): Key | undefined => {
  const aliases: Record<string, string> = {
    '-': '−', '*': '×', x: '×', '/': '÷', Enter: 'equals', '=': 'equals', '.': 'decimal', ',': 'decimal', '٫': 'decimal',
    Escape: 'all-clear', '٪': '%', n: 'sign', p: 'π', r: '√',
  }
  if (key === 'Backspace') return { id: 'backspace', label: '⌫', aria: 'حذف', action: { type: 'backspace' } }
  if (key === 'Delete' || key === 'c' || key === 'C') return { id: 'clear', label: 'CE', aria: 'مسح الإدخال', action: { type: 'clear' } }
  return byId.get(aliases[key] ?? key)
}
