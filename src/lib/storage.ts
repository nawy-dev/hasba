// localStorage can throw (private mode, blocked site data), so every access is guarded.
export const readSetting = (key: string): string | null => {
  try { return localStorage.getItem(key) } catch { return null }
}

export const writeSetting = (key: string, value: string): void => {
  try { localStorage.setItem(key, value) } catch { /* the app keeps working without persistence */ }
}

const MEMORY_KEY = 'nawy-calc-memory'

export const readMemory = (): number | null => {
  const stored = readSetting(MEMORY_KEY)
  const value = Number(stored)
  return stored && Number.isFinite(value) ? value : null
}

export const writeMemory = (value: number | null): void => writeSetting(MEMORY_KEY, value === null ? '' : String(value))

/** `value` keeps full precision; entries saved by earlier versions only have `result`. */
export type HistoryItem = { expression: string; result: string; time: number; value?: number }

const HISTORY_KEY = 'nawy-calc-history'
export const HISTORY_LIMIT = 50

export const readHistory = (): HistoryItem[] => {
  try {
    const value: unknown = JSON.parse(readSetting(HISTORY_KEY) ?? '[]')
    if (!Array.isArray(value)) return []
    return value.filter((item): item is HistoryItem =>
      typeof item?.expression === 'string' && typeof item?.result === 'string' && typeof item?.time === 'number')
  } catch {
    return []
  }
}

export const writeHistory = (history: HistoryItem[]): void => writeSetting(HISTORY_KEY, JSON.stringify(history))
