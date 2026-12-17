// CSV export and import for fuel entries. One row per fill.

export const COLUMNS = ['date', 'odometer', 'litres', 'amount', 'full_tank', 'missed_previous', 'station', 'fuel_type', 'notes']

const escape = (v) => {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(entries) {
  const rows = entries.map((e) =>
    [e.date, e.odometer, e.litres, e.amount, e.fullTank ? 'yes' : 'no', e.missedPrevious ? 'yes' : 'no', e.station, e.fuelType, e.notes]
      .map(escape)
      .join(','),
  )
  return [COLUMNS.join(','), ...rows].join('\n') + '\n'
}

export function parseCsvRows(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''))
}

const YES = new Set(['yes', 'y', 'true', '1', 'full'])

// Returns { entries, errors }. A row with an error is skipped, not guessed at.
export function fromCsv(text) {
  const [header, ...body] = parseCsvRows(text.replace(/^\uFEFF/, ''))
  if (!header) return { entries: [], errors: ['The file is empty.'] }
  const idx = Object.fromEntries(header.map((h, i) => [h.trim().toLowerCase().replace(/\s+/g, '_'), i]))
  const missing = ['date', 'odometer', 'litres', 'amount'].filter((c) => !(c in idx))
  if (missing.length) return { entries: [], errors: [`Missing column(s): ${missing.join(', ')}.`] }

  const get = (r, c) => (c in idx ? (r[idx[c]] ?? '').trim() : '')
  const entries = []
  const errors = []
  body.forEach((r, n) => {
    const line = n + 2
    const date = get(r, 'date')
    const odometer = Number(get(r, 'odometer'))
    const litres = Number(get(r, 'litres'))
    const amount = Number(get(r, 'amount'))
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return errors.push(`Line ${line}: date must be YYYY-MM-DD.`)
    if (!Number.isFinite(odometer) || odometer < 0) return errors.push(`Line ${line}: bad odometer.`)
    if (!Number.isFinite(litres) || litres <= 0) return errors.push(`Line ${line}: bad litres.`)
    if (!Number.isFinite(amount) || amount < 0) return errors.push(`Line ${line}: bad amount.`)
    entries.push({
      date,
      odometer,
      litres,
      amount,
      // A row without the column is taken as a full tank, the usual case.
      fullTank: 'full_tank' in idx ? YES.has(get(r, 'full_tank').toLowerCase()) : true,
      missedPrevious: YES.has(get(r, 'missed_previous').toLowerCase()),
      station: get(r, 'station'),
      fuelType: get(r, 'fuel_type'),
      notes: get(r, 'notes'),
    })
  })
  return { entries, errors }
}

export const SERVICE_COLUMNS = ['date', 'odometer', 'category', 'workshop', 'parts', 'labour', 'total', 'notes']

// One row per service visit; the parts go in one cell as "Part (Action) ₹cost; ...".
export function servicesToCsv(services) {
  const parts = (items) =>
    (items ?? [])
      .filter((i) => i.part?.trim())
      .map((i) => `${i.part.trim()} (${i.action})${Number(i.cost) ? ` ₹${Number(i.cost)}` : ''}`)
      .join('; ')
  const rows = services.map((s) =>
    [s.date, s.odometer, s.category, s.workshop, parts(s.items), s.labour || 0, s.total, s.notes].map(escape).join(','),
  )
  return [SERVICE_COLUMNS.join(','), ...rows].join('\n') + '\n'
}

export const EXPENSE_COLUMNS = ['date', 'odometer', 'source', 'category', 'description', 'amount', 'workshop']

// Every expense line, fuel and service, one flat row each.
export function expensesToCsv(lines) {
  const rows = lines.map((l) => [l.date, l.odometer, l.source, l.category, l.description, l.amount, l.workshop].map(escape).join(','))
  return [EXPENSE_COLUMNS.join(','), ...rows].join('\n') + '\n'
}
