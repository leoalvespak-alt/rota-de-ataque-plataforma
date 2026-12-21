function partsAt(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date)
  return Object.fromEntries(parts.map(p => [p.type, p.value]))
}

export function editorialLocalTime(instant: Date | string, timeZone: string): string {
  const p = partsAt(new Date(instant), timeZone)
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

export function editorialTimeToUtc(local: string, timeZone: string): string {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/u.test(local)) throw new Error('Informe uma data e hora válidas.')
  const base = Date.parse(`${local}:00Z`)
  if (!Number.isFinite(base) || new Date(base).toISOString().slice(0, 16) !== local) throw new Error('Data inválida.')
  const offsets = new Set<number>()
  for (const hours of [-36, -12, 0, 12, 36]) {
    const t = base + hours * 3600000
    const p = partsAt(new Date(t), timeZone)
    offsets.add(Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`) - t)
  }
  const candidates = [...offsets].map(offset => base - offset).filter(t => editorialLocalTime(new Date(t), timeZone) === local)
  if (candidates.length !== 1) throw new Error(candidates.length ? 'Horário ambíguo nesta zona. Escolha outro horário.' : 'Horário inexistente nesta zona.')
  return new Date(candidates[0]!).toISOString()
}
