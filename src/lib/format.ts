export type DigitStyle = 'latin' | 'arabic'

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

/** Converts Arabic-Indic and Persian digits (from Arabic keyboards) to 0-9. */
export const toLatinDigits = (text: string): string => text
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))

export const localizeDigits = (text: string, style: DigitStyle): string => {
  if (style === 'latin') return text
  return text
    .replace(/(\d)\./g, '$1٫')
    .replace(/,/g, '٬')
    .replace(/%/g, '٪')
    .replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)])
}

/** Groups thousands in the integer part only; keeps a trailing "." and any exponent as they are. */
const groupNumbers = (text: string): string => text.replace(
  /(\d+)(\.\d*)?(e[+-]?\d+)?/g,
  (_, integer: string, fraction = '', exponent = '') => integer.replace(/\B(?=(\d{3})+$)/g, ',') + fraction + exponent,
)

/** Formats a number or a whole expression such as "1200 × 3 =" for the screen. */
export const formatForScreen = (text: string, style: DigitStyle): string =>
  localizeDigits(groupNumbers(text), style)

/**
 * Turns pasted text such as "1,250 × 2" into the symbols the keyboard understands.
 * A comma followed by exactly three digits separates thousands; any other comma is a decimal point.
 */
export const normalizePasted = (text: string): string => toLatinDigits(text)
  .replace(/\s|=$|٬/g, '')
  .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
  .replace(/[,٫]/g, '.')
