// Preserve the precision of imported dates, including a year without a month.
export function formatDate(value?: string) {
  if (!value) return ''
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value)
  if (!match) return value
  return new Date(Number(match[1]), Number(match[2]) - 1).toLocaleDateString('en-US', {
    year: 'numeric', month: 'short',
  })
}
