// Fechas legibles para la interfaz. Las fechas del calendario son ISO yyyy-mm-dd sin hora:
// se interpretan como día del calendario local, nunca como instante UTC (si no, en España
// podrían salir un día antes o después).

const parts = (iso: string): [number, number, number] => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return [y, m, d]
}

const dayFormat = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' })

/** «4 de noviembre» */
export function formatDay(iso: string): string {
  const [y, m, d] = parts(iso)
  return dayFormat.format(new Date(y, m - 1, d))
}

/** Días naturales que faltan desde `todayIso` hasta `iso` (0 = hoy, negativo = pasado). */
export function daysUntil(iso: string, todayIso: string): number {
  const [y, m, d] = parts(iso)
  const [ty, tm, td] = parts(todayIso)
  // Date.UTC evita que un cambio de hora (horario de verano) altere el número de días
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000)
}
