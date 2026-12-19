// Small helpers shared by the shell and the file commands

export const seg = (t, c) => (c ? { t, c } : { t })
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
export const lineText = (l) => (typeof l === 'string' ? l : l.map((s) => s.t).join(''))

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function human(n) {
  if (n < 1024) return String(n)
  const units = ['K', 'M', 'G', 'T']
  let v = n
  let i = -1
  do {
    v /= 1024
    i++
  } while (v >= 1024 && i < units.length - 1)
  return (v < 10 ? (Math.ceil(v * 10) / 10).toFixed(1) : String(Math.ceil(v))) + units[i]
}

export function fmtDate(s) {
  const [day, time] = s.split(' ')
  const [, m, dd] = day.split('-')
  return `${MONTHS[+m - 1]} ${String(+dd).padStart(2, ' ')} ${time}`
}

export const ARCHIVE_RE = /\.(tar|tgz|gz|zip|bz2|xz)$/i

// colour class of a name in ls / tree
export function clsOf(node, name = '') {
  if (node.type === 'dir') return 'dir'
  if (node.type === 'link') return 'link'
  if (ARCHIVE_RE.test(name)) return 'arch'
  return node.mode[2] === 'x' ? 'exec' : undefined
}

// can the user "dev" write to this node?
export function canWrite(node) {
  if (node.owner === 'dev') return node.mode[1] === 'w'
  if (node.group === 'dev') return node.mode[4] === 'w'
  return node.mode[7] === 'w'
}

// A fake clock: every change moves it one minute forward
export function stamp(sh) {
  sh.tick = (sh.tick ?? 0) + 1
  const m = 9 * 60 + 30 + sh.tick
  const hh = String(Math.floor(m / 60) % 24).padStart(2, '0')
  const mm = String(m % 60).padStart(2, '0')
  return `2026-12-14 ${hh}:${mm}`
}
