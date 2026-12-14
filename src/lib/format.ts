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

/** Groups thousands in the integer part only; keeps a trailing "." while typing. */
const groupNumber = (raw: string): string => raw.replace(
  /(\d+)(\.\d*)?/g,
  (_, integer: string, fraction = '') => integer.replace(/\B(?=(\d{3})+$)/g, ',') + fraction,
)

/** Formats a number or a whole expression such as "1200 × 3 =" for the screen. */
export const formatForScreen = (text: string, style: DigitStyle): string =>
  localizeDigits(text.includes('e+') ? text : groupNumber(text), style)
