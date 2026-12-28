export function bytes(n: number) {
  if (n < 1000) return `${n} B`
  const units = ['KB', 'MB', 'GB']
  let i = -1
  do {
    n /= 1000
    i++
  } while (n >= 999.5 && i < units.length - 1)
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${units[i]}`
}
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`
export const stem = (name: string) => name.replace(/\.[^.]+$/, '') || 'file'
export const uid = () => crypto.randomUUID()
