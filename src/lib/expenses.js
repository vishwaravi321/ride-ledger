// General bike expenses: everything that is neither a fuel fill nor a service visit.
// Pure functions, unit tested.
//
// Expense shape:
//   { id, date: 'YYYY-MM-DD', odometer (number|null), category, description, amount, vendor, notes }

// group: running = part of the running cost; extras = accessories and gear, shown as their own
// line; purchase = the purchase, only in the cost of ownership.
export const EXPENSE_CATEGORIES = [
  { key: 'Supplies', label: 'Supplies', group: 'running', hint: 'Maintenance supplies: chain cleaner, lube, brush, oil top-up' },
  { key: 'Insurance', label: 'Insurance', group: 'running', hint: 'Yearly renewal' },
  { key: 'Tax & documents', label: 'Tax & documents', group: 'running', hint: 'PUC, RTO fees, road tax' },
  { key: 'Tyres & parts', label: 'Tyres & parts', group: 'running', hint: 'Bought outside a service' },
  { key: 'Wash & parking', label: 'Wash, parking & tolls', group: 'running', hint: 'Paid wash, parking, tolls' },
  { key: 'Fines', label: 'Fines', group: 'running', hint: 'Challans' },
  { key: 'Accessories', label: 'Accessories', group: 'extras', hint: 'Crash guard, cover, mount, bags' },
  { key: 'Riding gear', label: 'Riding gear', group: 'extras', hint: 'Helmet, jacket, gloves' },
  { key: 'Purchase', label: 'Purchase', group: 'purchase', hint: 'On-road price, once' },
  { key: 'Other', label: 'Other', group: 'running', hint: '' },
]

export const EXPENSE_KEYS = EXPENSE_CATEGORIES.map((c) => c.key)
export const categoryGroup = (key) => EXPENSE_CATEGORIES.find((c) => c.key === key)?.group ?? 'running'
export const categoryLabel = (key) => EXPENSE_CATEGORIES.find((c) => c.key === key)?.label ?? key

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d

export function sortExpenses(expenses) {
  return [...expenses].sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? 0) - (b.createdAt ?? 0))
}

// Recent distinct purchases, newest first, for one-tap repeat in the form.
export function quickRepeats(expenses, limit = 6) {
  const seen = new Set()
  const out = []
  for (const e of sortExpenses(expenses).reverse()) {
    if (e.category === 'Purchase') continue
    const key = `${e.category}|${e.description.trim().toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ category: e.category, description: e.description, amount: e.amount, vendor: e.vendor || '' })
    if (out.length === limit) break
  }
  return out
}

// Totals by category for a period prefix: '2026' for a year, '2026-12' for a month, '' for all.
export function expenseTotals(expenses, period = '') {
  const byCategory = {}
  let total = 0
  for (const e of expenses) {
    if (!e.date.startsWith(period) || e.category === 'Purchase') continue
    byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount
    total += e.amount
  }
  const rows = Object.entries(byCategory)
    .map(([category, amount]) => ({ category, amount: round(amount) }))
    .sort((a, b) => b.amount - a.amount)
  return { total: round(total), rows }
}

// The expense category a care task's cost belongs to, from its name.
export function careCategory(taskName) {
  if (/insurance/i.test(taskName)) return 'Insurance'
  if (/puc|pollution|rc |registration|road tax|permit/i.test(taskName)) return 'Tax & documents'
  if (/wash|clean & polish/i.test(taskName) && !/chain/i.test(taskName)) return 'Wash & parking'
  return 'Supplies'
}
