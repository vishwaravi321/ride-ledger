const nf = (d) => new Intl.NumberFormat('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d })

export const num = (n, d = 0) => (n === null || n === undefined || Number.isNaN(n) ? '–' : nf(d).format(n))
// Odometer readings keep the tenth the bike shows (10,734.3), without padding whole numbers.
const kmf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })
export const km = (n) => (n === null || n === undefined || Number.isNaN(n) ? '–' : kmf.format(n))
export const inr = (n, d = 0) => (n === null || n === undefined || Number.isNaN(n) ? '–' : `₹${nf(d).format(n)}`)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const shortDate = (iso) => {
  const [y, m, d] = iso.split('-')
  return `${Number(d)} ${MONTHS[m - 1]} ${y.slice(2)}`
}
export const monthLabel = (ym) => {
  const [y, m] = ym.split('-')
  return `${MONTHS[m - 1]} ${y.slice(2)}`
}
