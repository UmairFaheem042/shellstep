// Monitoring and performance: df, du, free, uptime, vmstat.
// The figures are a fixed, deterministic fake (Watch mode replays them), and they agree with each
// other and with top: free, vmstat and top all read the same process table through memInfo and
// cpuShares, and uptime reads the same fake clock. The disks are a fixed table (DISKS below);
// du measures the virtual filesystem for real.

import { cmpName, getNode, resolve } from './fs'
import { canRead, human } from './util'
import { BOOT, LOAD_AVERAGE, clockHMS, cpuShares, memInfo, wallSec } from './procops'

const err = (...lines) => ({ out: lines, fail: true })
const p2 = (n) => String(n).padStart(2, '0')
const DAY = 86400

/* ---------- docs for --help and man ---------- */

export const monDocs = {
  df: {
    short: 'report file system space usage',
    synopsis: 'df [-h] [-T] [-i] [-t TYPE] [-x TYPE] [--total] [FILE]...',
    desc: 'Show how full each mounted file system is: its size, how much is used and how much is left. With a FILE, show only the file system that holds it. Sizes are in 1K blocks unless you ask for -h.',
    options: [
      ['-h', 'human-readable sizes (powers of 1024: K, M, G)'],
      ['-H', 'human-readable sizes, powers of 1000'],
      ['-k', 'sizes in 1K blocks (the default)'],
      ['-m', 'sizes in 1M blocks'],
      ['-T', 'also print the file system type'],
      ['-i', 'count inodes (files) instead of space'],
      ['-t TYPE', 'only file systems of this type'],
      ['-x TYPE', 'leave out file systems of this type'],
      ['--total', 'add a total line at the end'],
    ],
  },
  du: {
    short: 'estimate file space usage',
    synopsis: 'du [-ahsck] [-d N] [FILE]...',
    desc: 'Add up the disk space used by each FILE, and by every folder below it. With no FILE it measures the current directory. Unlike df, which looks at a whole disk, du looks at the folders you name.',
    options: [
      ['-h', 'human-readable sizes (K, M, G)'],
      ['-s', 'one total per argument, not one line per folder'],
      ['-a', 'also list every file, not only folders'],
      ['-d N', 'only show folders up to N levels deep (also --max-depth=N)'],
      ['-c', 'add a grand total at the end'],
      ['-k', 'sizes in 1K blocks (the default)'],
      ['-m', 'sizes in 1M blocks'],
      ['-b', 'apparent size in bytes: what the files hold, not the disk space they take'],
    ],
  },
  free: {
    short: 'display the amount of free and used memory',
    synopsis: 'free [-b|-k|-m|-g] [-h] [-t] [-w] [--si]',
    desc: 'Show the total, used and free memory (RAM) and swap. The line to read is available: how much memory a new program could really get, counting cache that the system gives back when asked.',
    options: [
      ['-h', 'human-readable sizes (Ki, Mi, Gi)'],
      ['-b', 'show sizes in bytes'],
      ['-k', 'show sizes in kibibytes (the default)'],
      ['-m', 'show sizes in mebibytes'],
      ['-g', 'show sizes in gibibytes'],
      ['--si', 'use powers of 1000, not 1024'],
      ['-t', 'add a line with the totals of RAM and swap'],
      ['-w', 'wide: show buffers and cache in separate columns'],
    ],
  },
  uptime: {
    short: 'tell how long the system has been running',
    synopsis: 'uptime [-p] [-s]',
    desc: 'Print the time now, how long the machine has been up, how many users are logged in, and the load average: the number of programs that wanted the CPU, averaged over the last 1, 5 and 15 minutes.',
    options: [
      ['-p', 'pretty: only the time the machine has been up'],
      ['-s', 'since: the date and time it was started'],
    ],
  },
  vmstat: {
    short: 'report virtual memory statistics',
    synopsis: 'vmstat [-a] [-s] [-S UNIT] [DELAY [COUNT]]',
    desc: 'Report processes, memory, swap, disk I/O and CPU activity in one line. The first line is the average since boot. With DELAY and COUNT, print COUNT more lines, one every DELAY seconds. This practice shell does not really wait, and stops after 5 lines when you give no COUNT.',
    options: [
      ['-a', 'show active and inactive memory instead of buffers and cache'],
      ['-s', 'print a table of event counters and memory'],
      ['-S UNIT', 'show memory in k (1000), K (1024), m (1000000) or M (1048576) bytes'],
    ],
  },
}

/* ---------- argument parsing ---------- */

// short: letters without a value; valued: letters that take a value (-d 1, -d1);
// long: { '--name': letter }; longValued: { '--name': letter } written --name=VALUE
function parseArgs(cmd, args, { short = '', valued = '', long = {}, longValued = {} }) {
  const flags = new Set()
  const vals = {}
  const rest = []
  let end = false
  const bad = (what) => ({ error: [`${cmd}: ${what}`, `Try '${cmd} --help' for more information.`] })
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (end || a === '-' || !a.startsWith('-')) {
      rest.push(a)
    } else if (a === '--') {
      end = true
    } else if (a.startsWith('--')) {
      const [name, value] = a.split(/=(.*)/s)
      if (long[name] && value === undefined) flags.add(long[name])
      else if (longValued[name]) {
        const v = value ?? args[++i]
        if (v === undefined) return bad(`option '${name}' requires an argument`)
        vals[longValued[name]] = v
      } else return bad(`unrecognized option '${a}'`)
    } else {
      for (let k = 1; k < a.length; k++) {
        const ch = a[k]
        if (short.includes(ch)) flags.add(ch)
        else if (valued.includes(ch)) {
          const rest2 = a.slice(k + 1)
          const v = rest2 !== '' ? rest2 : args[++i]
          if (v === undefined) return bad(`option requires an argument -- '${ch}'`)
          vals[ch] = v
          break
        } else return bad(`invalid option -- '${ch}'`)
      }
    }
  }
  return { flags, vals, rest }
}

/* ---------- memory in KiB, shared by free and vmstat ---------- */

const BUFFERS_KIB = 61440 // 60 MiB of the buff/cache figure is buffers, the rest is page cache
const SHARED_KIB = 12288

export function machineMem(sh) {
  const m = memInfo(sh)
  const total = Math.round(m.total * 1024)
  const buffCache = Math.round(m.cache * 1024)
  const used = Math.round(m.used * 1024)
  const swapTotal = Math.round(m.swapTotal * 1024)
  return {
    total, used, free: total - used - buffCache, shared: SHARED_KIB, buffCache,
    buffers: BUFFERS_KIB, cache: buffCache - BUFFERS_KIB, avail: Math.round(m.avail * 1024),
    swapTotal, swapUsed: 0, swapFree: swapTotal,
  }
}

/* ---------- free ---------- */

// 3.8Gi, 120Mi, 0B: one decimal below 10, none from 10 up
function humanFree(bytes, si) {
  const base = si ? 1000 : 1024
  const units = si ? ['B', 'k', 'M', 'G', 'T'] : ['B', 'Ki', 'Mi', 'Gi', 'Ti']
  let v = bytes
  let i = 0
  while (v >= base && i < units.length - 1) {
    v /= base
    i++
  }
  if (i === 0) return `${Math.round(v)}B`
  return (v < 10 ? v.toFixed(1) : String(Math.round(v))) + units[i]
}

function freeCommand(sh, args) {
  const p = parseArgs('free', args, {
    short: 'bkmghtw',
    long: {
      '--bytes': 'b', '--kibi': 'k', '--mebi': 'm', '--gibi': 'g', '--kilo': 'K', '--mega': 'M', '--giga': 'G',
      '--human': 'h', '--total': 't', '--wide': 'w', '--si': 'S',
    },
  })
  if (p.error) return err(...p.error)
  if (p.rest.length) return err(`free: extra operand '${p.rest[0]}'`)
  const f = p.flags
  const si = f.has('S')
  const isHuman = f.has('h')
  // if several unit options are given, the order is not kept: the first one in this list wins
  const unit = f.has('b') ? 1 : f.has('K') ? 1000 : f.has('M') ? 1000 ** 2 : f.has('G') ? 1000 ** 3 : f.has('m') ? 1024 ** 2 : f.has('g') ? 1024 ** 3 : si && !f.has('k') ? 1000 : 1024
  const show = (kib) => {
    const bytes = kib * 1024
    return isHuman ? humanFree(bytes, si) : String(Math.floor(bytes / unit))
  }

  const m = machineMem(sh)
  const wide = f.has('w')
  const head = wide ? ['total', 'used', 'free', 'shared', 'buffers', 'cache', 'available'] : ['total', 'used', 'free', 'shared', 'buff/cache', 'available']
  const mem = wide
    ? [m.total, m.used, m.free, m.shared, m.buffers, m.cache, m.avail]
    : [m.total, m.used, m.free, m.shared, m.buffCache, m.avail]
  const row = (label, cells) => label.padEnd(7) + cells.map((c) => String(c).padStart(12)).join('')
  const out = [
    row('', head),
    row('Mem:', mem.map(show)),
    row('Swap:', [m.swapTotal, m.swapUsed, m.swapFree].map(show)),
  ]
  if (f.has('t')) out.push(row('Total:', [m.total + m.swapTotal, m.used + m.swapUsed, m.free + m.swapFree].map(show)))
  return { out }
}

/* ---------- uptime ---------- */

const UPTIME_USERS = 2

function uptimeCommand(sh, args) {
  const p = parseArgs('uptime', args, { short: 'ps', long: { '--pretty': 'p', '--since': 's' } })
  if (p.error) return err(...p.error)
  if (p.rest.length) return err(`uptime: unexpected argument '${p.rest[0]}'`)
  const now = wallSec(sh)
  const up = now - BOOT
  const d = Math.floor(up / DAY)
  const h = Math.floor((up % DAY) / 3600)
  const m = Math.floor((up % 3600) / 60)

  if (p.flags.has('s')) {
    const day = Math.floor(BOOT / DAY)
    return { out: [`2026-12-${p2(14 + day)} ${clockHMS(BOOT)}`] }
  }
  if (p.flags.has('p')) {
    const bits = []
    if (d) bits.push(`${d} day${d > 1 ? 's' : ''}`)
    if (h) bits.push(`${h} hour${h > 1 ? 's' : ''}`)
    if (m || !bits.length) bits.push(`${m} minute${m === 1 ? '' : 's'}`)
    return { out: ['up ' + bits.join(', ')] }
  }
  const upText = (d ? `${d} day${d > 1 ? 's' : ''}, ` : '') + (h ? `${String(h).padStart(2)}:${p2(m)}` : `${m} min`)
  return { out: [` ${clockHMS(now)} up ${upText},  ${UPTIME_USERS} users,  load average: ${LOAD_AVERAGE}`] }
}

/* ---------- vmstat ---------- */

const WOBBLE = [0, 1, -1, 1, 0, -1, 0, 1]
const wob = (s, k) => WOBBLE[(s * 3 + k) % WOBBLE.length]

// the CPU split, rounded to whole percents that add up to 100
function cpuRow(sh, s) {
  const c = cpuShares(sh.procs)
  const j = wob(s, 0)
  let us = Math.max(0, Math.round(c.us) + j)
  const sy = Math.round(c.sy)
  const wa = Math.round(c.wa)
  us = Math.min(us, 100 - sy - wa)
  return { us, sy, wa, st: 0, gu: 0, id: 100 - us - sy - wa }
}

function vmSample(sh, s, kib, active) {
  const run = sh.procs.filter((p) => p.stat[0] === 'R').length
  const m = machineMem(sh)
  const mem = active
    ? [kib(m.free), kib(Math.round((m.used + m.cache) * 0.42)), kib(Math.round((m.used + m.cache) * 0.58))]
    : [kib(m.free), kib(m.buffers), kib(m.cache)]
  if (s === 0) {
    // the first line is the average since boot: a long idle time with a short busy spell
    const up = wallSec(sh) - BOOT
    const cpuSecs = sh.procs.reduce((sum, p) => sum + p.cpuSecs, 0)
    const us = Math.max(1, Math.round((cpuSecs * 100) / up))
    return [run, 0, kib(m.swapUsed), ...mem, 0, 0, 38, 11, 164, 291, us, 1, 100 - us - 1, 0, 0, 0]
  }
  const c = cpuRow(sh, s)
  return [
    run, 0, kib(m.swapUsed), ...mem, 0, 0,
    s % 4 === 2 ? 16 : 0, s % 3 === 1 ? 24 : 0,
    280 + Math.round(c.us * 2.5) + wob(s, 1) * 9, 410 + c.us * 4 + wob(s, 2) * 17,
    c.us, c.sy, c.id, c.wa, c.st, c.gu,
  ]
}

const VM_UNITS = { k: 1000, K: 1024, m: 1000 ** 2, M: 1024 ** 2 }

function vmstatStats(sh) {
  const m = machineMem(sh)
  const up = wallSec(sh) - BOOT
  const cpuSecs = sh.procs.reduce((sum, p) => sum + p.cpuSecs, 0)
  const user = Math.round(cpuSecs * 100)
  const sys = Math.round(user * 0.46)
  const iowait = 2113
  const irq = 0
  const soft = Math.round(up * 0.9)
  const idle = Math.max(0, up * 100 - user - sys - iowait - soft)
  const bootEpoch = Date.UTC(2026, 11, 14) / 1000 + BOOT
  const k = (n, text) => `${String(n).padStart(13)} K ${text}`
  const n = (v, text) => `${String(v).padStart(13)} ${text}`
  const inactive = Math.round((m.used + m.cache) * 0.42)
  return [
    k(m.total, 'total memory'),
    k(m.used, 'used memory'),
    k(Math.round((m.used + m.cache) * 0.58), 'active memory'),
    k(inactive, 'inactive memory'),
    k(m.free, 'free memory'),
    k(m.buffers, 'buffer memory'),
    k(m.cache, 'swap cache'),
    k(m.swapTotal, 'total swap'),
    k(m.swapUsed, 'used swap'),
    k(m.swapFree, 'free swap'),
    n(user, 'non-nice user cpu ticks'),
    n(0, 'nice user cpu ticks'),
    n(sys, 'system cpu ticks'),
    n(idle, 'idle cpu ticks'),
    n(iowait, 'IO-wait cpu ticks'),
    n(irq, 'IRQ cpu ticks'),
    n(soft, 'softirq cpu ticks'),
    n(0, 'stolen cpu ticks'),
    n(0, 'non-nice guest cpu ticks'),
    n(0, 'nice guest cpu ticks'),
    n(1428364, 'pages paged in'),
    n(412907, 'pages paged out'),
    n(0, 'pages swapped in'),
    n(0, 'pages swapped out'),
    n(Math.round(up * 1.64), 'interrupts'),
    n(Math.round(up * 2.91), 'CPU context switches'),
    n(bootEpoch, 'boot time'),
    n(Math.round(up / 56) + (sh.nextPid - 2301), 'forks'),
  ]
}

function vmstatCommand(sh, args) {
  const p = parseArgs('vmstat', args, { short: 'as', valued: 'S' })
  if (p.error) return err(...p.error)
  const usage = err('Usage:', ' vmstat [options] [delay [count]]', '', 'Options:', ' -a  active/inactive memory', ' -s  event counter statistics', ' -S  unit: k, K, m or M', '', 'For more details see vmstat(8).')
  if (p.flags.has('s')) return { out: vmstatStats(sh) }
  let div = 1024
  if (p.vals.S !== undefined) {
    if (!VM_UNITS[p.vals.S]) return err('-S requires k, K, m or M (default is K)')
    div = VM_UNITS[p.vals.S]
  }
  if (p.rest.length > 2 || p.rest.some((a) => !/^\d+$/.test(a))) return usage
  const delay = p.rest[0] !== undefined ? Number(p.rest[0]) : null
  const count = p.rest[1] !== undefined ? Number(p.rest[1]) : null
  if (delay === 0 || count === 0) return usage
  const lines = delay === null ? 1 : count ?? 5
  const active = p.flags.has('a')
  const kib = (n) => Math.floor((n * 1024) / div)

  const cell = (v, w) => String(v).padStart(w)
  const widths = [2, 2, 6, 6, 6, 6, 4, 4, 5, 5, 4, 4, 2, 2, 2, 2, 2, 2]
  const out = [
    'procs -----------memory---------- ---swap-- -----io---- -system-- -------cpu-------',
    ` r  b   swpd   free  ${active ? 'inact active' : ' buff  cache'}   si   so    bi    bo   in   cs us sy id wa st gu`,
  ]
  for (let s = 0; s < Math.min(lines, 60); s++) out.push(vmSample(sh, s, kib, active).map((v, i) => cell(v, widths[i])).join(' '))
  if (delay !== null && count === null) out.push('', '(a real vmstat keeps printing a line every few seconds until you press Ctrl+C: this practice shell stops after 5 lines)')
  return { out }
}

/* ---------- df ---------- */

// the mounted file systems: a fixed table, in KiB. The app log warned at 09:02 that the disk was at 81%
export const DISKS = [
  { dev: 'udev', type: 'devtmpfs', mount: '/dev', size: 3990820, used: 0, avail: 3990820, inodes: 997705, iused: 428 },
  { dev: 'tmpfs', type: 'tmpfs', mount: '/run', size: 401828, used: 1152, avail: 400676, inodes: 1004570, iused: 782 },
  { dev: '/dev/sda2', type: 'ext4', mount: '/', size: 30787492, used: 23665000, avail: 5583118, inodes: 1966080, iused: 412346 },
  { dev: 'tmpfs', type: 'tmpfs', mount: '/dev/shm', size: 4018278, used: 0, avail: 4018278, inodes: 1004570, iused: 1 },
  { dev: 'tmpfs', type: 'tmpfs', mount: '/run/lock', size: 5120, used: 0, avail: 5120, inodes: 1004570, iused: 2 },
  { dev: '/dev/sda1', type: 'vfat', mount: '/boot/efi', size: 523244, used: 6220, avail: 517024, inodes: 0, iused: 0 },
  { dev: 'tmpfs', type: 'tmpfs', mount: '/run/user/1000', size: 401828, used: 36, avail: 401792, inodes: 200914, iused: 31 },
]

// 3.9G with powers of 1000: df rounds up, like du
function humanSI(n) {
  if (n < 1000) return String(n)
  const units = ['k', 'M', 'G', 'T']
  let v = n
  let i = -1
  do {
    v /= 1000
    i++
  } while (v >= 1000 && i < units.length - 1)
  return (v < 10 ? (Math.ceil(v * 10) / 10).toFixed(1) : String(Math.ceil(v))) + units[i]
}

const usePct = (used, free) => (used + free === 0 ? '-' : Math.ceil((used * 100) / (used + free)) + '%')

// the mount point that holds an absolute path: the longest one that is a prefix of it
// (mounts are read from sh.mounts, so a disk mounted with mount shows up here)
function mountOf(sh, abs) {
  const disks = sh.mounts ?? DISKS
  let best = disks[0]
  let len = -1
  for (const d of disks) {
    const hit = d.mount === '/' || abs === d.mount || abs.startsWith(d.mount + '/')
    if (hit && d.mount.length > len) {
      best = d
      len = d.mount.length
    }
  }
  return best
}

function dfCommand(sh, args) {
  const p = parseArgs('df', args, {
    short: 'hHkmTi',
    valued: 'tx',
    long: { '--human-readable': 'h', '--si': 'H', '--print-type': 'T', '--inodes': 'i', '--total': 'c' },
    longValued: { '--type': 't', '--exclude-type': 'x' },
  })
  if (p.error) return err(...p.error)
  const f = p.flags
  const inodes = f.has('i')
  const showType = f.has('T')
  const human1024 = f.has('h')
  const humanSi = f.has('H')

  let rows
  let failed = false
  const out = []
  if (p.rest.length) {
    rows = []
    for (const a of p.rest) {
      const abs = resolve(sh.cwd, a)
      if (!getNode(sh.fs, abs)) {
        out.push(`df: ${a}: No such file or directory`)
        failed = true
        continue
      }
      const d = mountOf(sh, abs)
      if (!rows.includes(d)) rows.push(d)
    }
    if (!rows.length) return { out, fail: true }
  } else rows = [...(sh.mounts ?? DISKS)]
  if (p.vals.t !== undefined) rows = rows.filter((d) => d.type === p.vals.t)
  if (p.vals.x !== undefined) rows = rows.filter((d) => d.type !== p.vals.x)
  if (!rows.length) return err('df: no file systems processed')

  const total = f.has('c')
    ? {
        dev: 'total', type: '-', mount: '-',
        size: rows.reduce((s, d) => s + d.size, 0), used: rows.reduce((s, d) => s + d.used, 0), avail: rows.reduce((s, d) => s + d.avail, 0),
        inodes: rows.reduce((s, d) => s + d.inodes, 0), iused: rows.reduce((s, d) => s + d.iused, 0),
      }
    : null
  const all = total ? [...rows, total] : rows

  const space = (kib) => (human1024 ? human(kib * 1024) : humanSi ? humanSI(kib * 1024) : f.has('m') ? String(Math.ceil(kib / 1024)) : String(kib))
  const count = (n) => (human1024 ? human(n) : humanSi ? humanSI(n) : String(n))
  const minNum = human1024 || humanSi ? 5 : 0

  const head = inodes
    ? ['Filesystem', ...(showType ? ['Type'] : []), 'Inodes', 'IUsed', 'IFree', 'IUse%', 'Mounted on']
    : ['Filesystem', ...(showType ? ['Type'] : []), f.has('m') ? '1M-blocks' : human1024 || humanSi ? 'Size' : '1K-blocks', 'Used', human1024 || humanSi ? 'Avail' : 'Available', 'Use%', 'Mounted on']
  const body = all.map((d) =>
    inodes
      ? [d.dev, ...(showType ? [d.type] : []), count(d.inodes), count(d.iused), count(d.inodes - d.iused), usePct(d.iused, d.inodes - d.iused), d.mount]
      : [d.dev, ...(showType ? [d.type] : []), space(d.size), space(d.used), space(d.avail), usePct(d.used, d.avail), d.mount]
  )
  const last = head.length - 1
  const left = new Set([0, last, ...(showType ? [1] : [])])
  const widths = head.map((h, i) => {
    const w = Math.max(h.length, ...body.map((r) => r[i].length))
    if (i === 0) return Math.max(14, w)
    if (left.has(i) || i === last || head[i].endsWith('%')) return w
    return Math.max(w, minNum)
  })
  const fmt = (r) =>
    r
      .map((c, i) => (i === last ? c : left.has(i) ? c.padEnd(widths[i]) : c.padStart(widths[i])))
      .join(' ')
  out.push(fmt(head), ...body.map(fmt))
  return { out, fail: failed }
}

/* ---------- du ---------- */

// disk space a node takes: whole 4 KiB blocks, so a 72-byte file still takes 4K and an empty one nothing.
// -b / --apparent-size reports what the file holds instead
function nodeBytes(node, apparent) {
  if (apparent) return node.size
  if (node.type === 'link') return 0
  if (node.type === 'dir') return 4096
  return node.size === 0 ? 0 : Math.ceil(node.size / 4096) * 4096
}

function duCommand(sh, args) {
  const p = parseArgs('du', args, {
    short: 'hsackmbxL',
    valued: 'd',
    long: { '--human-readable': 'h', '--summarize': 's', '--all': 'a', '--total': 'c', '--apparent-size': 'A', '--bytes': 'b' },
    longValued: { '--max-depth': 'd' },
  })
  if (p.error) return err(...p.error)
  const f = p.flags
  let maxDepth = f.has('s') ? 0 : null
  if (p.vals.d !== undefined) {
    if (!/^\d+$/.test(p.vals.d)) return err(`du: invalid maximum depth '${p.vals.d}'`)
    maxDepth = Number(p.vals.d)
  }
  const apparent = f.has('A') || f.has('b')
  const fmt = (bytes) => {
    if (f.has('h')) return human(bytes)
    if (f.has('b')) return String(bytes)
    if (f.has('m')) return String(Math.ceil(bytes / 1048576))
    return String(Math.ceil(bytes / 1024))
  }

  const out = []
  const seen = new Set()
  let failed = false
  let grand = 0

  const walk = (node, display, depth) => {
    if (node.ino !== undefined) {
      if (seen.has(node.ino) && node.type !== 'dir') return 0
      seen.add(node.ino)
    }
    let total = nodeBytes(node, apparent)
    if (node.type === 'dir') {
      if (!canRead(node)) {
        out.push(`du: cannot read directory '${display}': Permission denied`)
        failed = true
      } else {
        for (const name of Object.keys(node.children).sort(cmpName)) {
          const child = node.children[name]
          const path = display === '/' ? '/' + name : display + '/' + name
          total += walk(child, path, depth + 1)
        }
      }
      if (maxDepth === null || depth <= maxDepth) out.push(`${fmt(total)}\t${display}`)
    } else if (depth === 0 || (f.has('a') && (maxDepth === null || depth <= maxDepth))) {
      out.push(`${fmt(total)}\t${display}`)
    }
    return total
  }

  const targets = p.rest.length ? p.rest : ['.']
  for (const a of targets) {
    const abs = resolve(sh.cwd, a)
    const node = getNode(sh.fs, abs, false)
    if (!node) {
      out.push(`du: cannot access '${a}': No such file or directory`)
      failed = true
      continue
    }
    const shown = a.length > 1 ? a.replace(/\/+$/, '') : a
    grand += walk(node.type === 'link' && a.endsWith('/') ? getNode(sh.fs, abs) : node, shown, 0)
  }
  if (f.has('c')) out.push(`${fmt(grand)}\ttotal`)
  return { out, fail: failed }
}

export const monCommands = {
  df: dfCommand,
  du: duCommand,
  free: freeCommand,
  uptime: uptimeCommand,
  vmstat: vmstatCommand,
}
