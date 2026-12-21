// Processes and jobs: ps, top, kill, sleep, jobs, bg, fg.
// The process table lives on the shell (sh.procs). Everything in it is a fixed, deterministic
// fake, so the same commands always give the same pids and numbers (Watch mode replays them).
// Nothing here uses the real clock: see wallSec().

import { getIdentity, isRoot } from './identity'

const err = (...lines) => ({ out: lines, fail: true })
const p2 = (n) => String(n).padStart(2, '0')

/* ---------- the fake clock ---------- */

const DAY = 86400
export const BOOT = -140480 // Sat 2026-12-12 08:58:40, in seconds relative to 2026-12-14 00:00:00

// "now": starts at Mon 2026-12-14 09:30:00. Each file change moves it a minute (sh.tick),
// and every command line takes 7 seconds (sh.count)
export const wallSec = (sh) => 9 * 3600 + 30 * 60 + (sh.tick ?? 0) * 60 + (sh.count ?? 0) * 7

export function clockHMS(sec) {
  const s = ((sec % DAY) + DAY) % DAY
  return `${p2(Math.floor(s / 3600))}:${p2(Math.floor((s % 3600) / 60))}:${p2(s % 60)}`
}
const clockHM = (sec) => clockHMS(sec).slice(0, 5)
const dayOf = (sec) => Math.floor(sec / DAY) // 0 is Monday 14 December
export const dateNum = (sec) => 14 + dayOf(sec)
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const weekday = (sec) => WEEKDAYS[((dayOf(sec) % 7) + 7) % 7]

// START / STIME column: the time if it began today, otherwise the day (Dec12)
const startLabel = (sec, now) => (dayOf(sec) === dayOf(now) ? clockHM(sec) : `Dec${dateNum(sec)}`)

// CPU time in the three styles the tools use: 00:01:08, 1:08 and 1:08.31
const timeHMS = (s) => `${p2(Math.floor(s / 3600))}:${p2(Math.floor((s % 3600) / 60))}:${p2(Math.floor(s % 60))}`
const timeMS = (s) => `${Math.floor(s / 60)}:${p2(Math.floor(s % 60))}`
const timeTop = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`

// "2 days ago", "1h 30min ago": how systemctl and journalctl describe an age
export function agoText(secs) {
  const s = Math.max(0, Math.floor(secs))
  const d = Math.floor(s / DAY)
  const h = Math.floor((s % DAY) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d >= 2) return `${d} days ago`
  if (d === 1) return `1 day ${h}h ago`
  if (s >= 6 * 3600) return `${h}h ago`
  if (s >= 3600) return `${h}h ${m}min ago`
  if (s >= 300) return `${m}min ago`
  if (s >= 60) return `${m}min ${s % 60}s ago`
  return `${s}s ago`
}

/* ---------- the machine's size, shared by top (and later by free, uptime and friends) ---------- */

export const MEM_TOTAL = 3924.1 // MiB
const MEM_KIB = Math.round(MEM_TOTAL * 1024)
export const LOAD_AVERAGE = '0.92, 0.88, 0.81' // it lags behind reality, as real load averages do

export function memInfo(sh) {
  const rss = sh.procs.reduce((sum, p) => sum + p.rss, 0) / 1024
  const used = 1180 + rss
  const cache = 1571.5
  const free = MEM_TOTAL - used - cache
  return { total: MEM_TOTAL, used, free, cache, avail: free + cache * 0.75, swapTotal: 2048 }
}

// how the CPU time is split, in percent, for a list of processes. top prints it as it is,
// and vmstat (monops.js) rounds the same figures, so the two tools always agree
export function cpuShares(list) {
  const us = list.reduce((s, p) => s + p.cpu, 0)
  const sy = 0.3 + us * 0.02
  const wa = 0.1
  const si = 0.2
  const id = Math.max(0, 100 - us - sy - wa - si)
  return { us, sy, wa, si, id }
}

/* ---------- the process table ---------- */

export const SHELL_PID = 2045

const proc = (pid, ppid, user, comm, cmd, o = {}) => ({
  pid, ppid, user, comm, cmd,
  tty: '?', stat: 'Ss', vsz: 0, rss: 0, shr: 0, cpu: 0, cpuSecs: 0, start: BOOT + 20,
  ...o,
})

// the people and programs already on the machine when the practice starts
function seedProcs() {
  return [
    proc(1, 0, 'root', 'systemd', '/sbin/init', { vsz: 22436, rss: 13340, shr: 9216, cpuSecs: 183.4, start: BOOT }),
    proc(2, 0, 'root', 'kthreadd', '[kthreadd]', { stat: 'S', cpuSecs: 1.2, start: BOOT }),
    proc(290, 1, 'root', 'systemd-journal', '/usr/lib/systemd/systemd-journald', { vsz: 56380, rss: 16120, shr: 15004, cpu: 0.1, cpuSecs: 20.8, start: BOOT + 10 }),
    proc(340, 1, 'root', 'systemd-logind', '/usr/lib/systemd/systemd-logind', { vsz: 16816, rss: 8192, shr: 7396, cpuSecs: 4.1, start: BOOT + 15 }),
    proc(412, 1, 'root', 'nginx', 'nginx: master process /usr/sbin/nginx -g daemon on; master_process on;', {
      vsz: 55152, rss: 5384, shr: 4300, cpuSecs: 0.4, start: BOOT + 22, unit: 'nginx', reloads: true,
    }),
    proc(413, 412, 'www-data', 'nginx', 'nginx: worker process', {
      stat: 'S', vsz: 55840, rss: 4056, shr: 2900, cpuSecs: 0.8, start: BOOT + 22, unit: 'nginx', respawn: true,
    }),
    proc(640, 1, 'root', 'cron', '/usr/sbin/cron -f -P', { vsz: 8596, rss: 3456, shr: 3200, cpuSecs: 2.2, start: BOOT + 9, unit: 'cron' }),
    proc(812, 1, 'root', 'sshd', 'sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups', {
      vsz: 15432, rss: 6824, shr: 5600, cpuSecs: 3.3, start: BOOT + 25, unit: 'ssh',
    }),
    proc(1204, 1, 'dev', 'node', '/usr/bin/node /home/dev/projects/webapp/src/app.js', {
      stat: 'Ssl', vsz: 1148284, rss: 52844, shr: 38720, cpu: 1.2, cpuSecs: 96.5, start: 8 * 3600 + 1, unit: 'webapp',
    }),
    proc(1470, 812, 'root', 'sshd', 'sshd: dev [priv]', { vsz: 17368, rss: 10960, shr: 9300, cpuSecs: 0.3, start: 8 * 3600 + 55 * 60 }),
    proc(1481, 1470, 'dev', 'sshd', 'sshd: dev@pts/1', { stat: 'S', vsz: 17636, rss: 7524, shr: 5800, cpuSecs: 0.4, start: 8 * 3600 + 55 * 60 }),
    proc(1488, 1481, 'dev', 'bash', '-bash', { tty: 'pts/1', vsz: 8740, rss: 5488, shr: 3500, cpuSecs: 0.2, start: 8 * 3600 + 55 * 60 + 2 }),
    // started by hand in the second terminal, and chewing the CPU
    proc(1530, 1488, 'dev', 'node', 'node app.js', {
      tty: 'pts/1', stat: 'Rl+', vsz: 1131096, rss: 212480, shr: 30100, cpu: 87.4, cpuSecs: 1460.31, start: 9 * 3600 + 2 * 60,
    }),
    // a backup script that hangs, and has been told to ignore the polite stop signal
    proc(1655, 1488, 'dev', 'backup.sh', '/bin/bash /home/dev/projects/scripts/backup.sh', {
      tty: 'pts/1', stat: 'S', vsz: 8216, rss: 3104, shr: 2800, cpuSecs: 0.3, start: 9 * 3600 + 10 * 60, ignores: ['TERM'],
    }),
    proc(2033, 812, 'root', 'sshd', 'sshd: dev [priv]', { vsz: 17368, rss: 10960, shr: 9300, cpuSecs: 0.3, start: 9 * 3600 + 20 * 60 }),
    proc(2044, 2033, 'dev', 'sshd', 'sshd: dev@pts/0', { stat: 'S', vsz: 17636, rss: 7524, shr: 5800, cpuSecs: 0.4, start: 9 * 3600 + 20 * 60 }),
    proc(SHELL_PID, 2044, 'dev', 'bash', '-bash', { tty: 'pts/0', vsz: 8740, rss: 5656, shr: 3500, cpuSecs: 0.2, start: 9 * 3600 + 20 * 60 + 2 }),
  ]
}

export function createProcState() {
  return {
    procs: seedProcs(),
    nextPid: 2301,
    shellPid: SHELL_PID,
    jobs: [], // { id, pid, cmd, state: 'Running' | 'Stopped', seq }
    jobTouch: 0,
    siblings: [], // the commands of the pipeline being run right now (they show up in ps)
    stage: null, // the one of them that is running
  }
}

// adds a new running process to the table
export function spawnProc(sh, pid, ppid, user, comm, cmd, o = {}) {
  const p = proc(pid, ppid, user, comm, cmd, { start: wallSec(sh), ...o })
  sh.procs.push(p)
  return p
}

/* ---------- signals ---------- */

const SIGNALS = [
  'HUP', 'INT', 'QUIT', 'ILL', 'TRAP', 'ABRT', 'BUS', 'FPE', 'KILL', 'USR1', 'SEGV', 'USR2', 'PIPE', 'ALRM', 'TERM', 'STKFLT',
  'CHLD', 'CONT', 'STOP', 'TSTP', 'TTIN', 'TTOU', 'URG', 'XCPU', 'XFSZ', 'VTALRM', 'PROF', 'WINCH', 'POLL', 'PWR', 'SYS',
]

function parseSignal(spec) {
  if (/^\d+$/.test(spec)) {
    const n = Number(spec)
    if (n === 0) return { num: 0, name: '0' }
    return n >= 1 && n <= SIGNALS.length ? { num: n, name: SIGNALS[n - 1] } : null
  }
  const name = spec.toUpperCase().replace(/^SIG/, '')
  const i = SIGNALS.indexOf(name)
  return i < 0 ? null : { num: i + 1, name }
}

export const signalNumber = (name) => SIGNALS.indexOf(name) + 1

// what bash prints about a job that a signal ended
const JOB_WORD = { KILL: 'Killed', HUP: 'Hangup', INT: 'Interrupt', QUIT: 'Quit', USR1: 'User defined signal 1', USR2: 'User defined signal 2' }

/* ---------- jobs ---------- */

// stopped jobs rank first, then the most recently touched
function jobRanks(sh) {
  return [...sh.jobs].sort((a, b) => (b.state === 'Stopped') - (a.state === 'Stopped') || b.seq - a.seq)
}

function jobMark(sh, job) {
  const ranks = jobRanks(sh)
  return ranks[0] === job ? '+' : ranks[1] === job ? '-' : ' '
}

const jobText = (job) => job.cmd + (job.state === 'Running' ? ' &' : '')

function jobLine(sh, job, word, withPid = false) {
  return `[${job.id}]${jobMark(sh, job)} ${withPid ? job.pid + ' ' : ' '}${word.padEnd(24)}${jobText(job)}`
}

function findJob(sh, spec) {
  const s = spec.replace(/^%/, '')
  const ranks = jobRanks(sh)
  if (s === '' || s === '+' || s === '%') return ranks[0] ?? null
  if (s === '-') return ranks[1] ?? null
  if (/^\d+$/.test(s)) return sh.jobs.find((j) => j.id === Number(s)) ?? null
  return sh.jobs.find((j) => j.cmd.startsWith(s)) ?? null
}

export function freeJobId(sh) {
  let id = 1
  while (sh.jobs.some((j) => j.id === id)) id++
  return id
}

// `sleep 300 &`: a real entry in the process table and in the job list
export function startJob(sh, pid, text) {
  const id = freeJobId(sh)
  spawnProc(sh, pid, sh.shellPid, getIdentity().name, 'sleep', text, { tty: 'pts/0', stat: 'S', vsz: 5384, rss: 1152, shr: 1024 })
  sh.jobs.push({ id, pid, cmd: text, state: 'Running', seq: ++sh.jobTouch })
  return [`[${id}] ${pid}`]
}

/* ---------- delivering a signal ---------- */

function endProc(sh, p, sig, notes) {
  const job = sh.jobs.find((j) => j.pid === p.pid)
  if (job) {
    notes.push(jobLine(sh, job, JOB_WORD[sig.name] ?? 'Terminated'))
    sh.jobs = sh.jobs.filter((j) => j !== job)
  }
  sh.procs = sh.procs.filter((x) => x !== p)
  for (const x of sh.procs) if (x.ppid === p.pid) x.ppid = 1 // orphans are adopted by systemd
  sh.onProcExit?.(p, sig)
}

// SIGCONT: a stopped process carries on
function resume(sh, p) {
  if (p.stat[0] !== 'T') return
  p.stat = 'S' + p.stat.slice(1)
  const job = sh.jobs.find((j) => j.pid === p.pid)
  if (job) {
    job.state = 'Running'
    job.seq = ++sh.jobTouch
  }
}

// returns the lines bash would print about jobs that changed
export function deliver(sh, p, sig) {
  const notes = []
  const name = sig.name
  if (p.pid === 1) return notes // the kernel never lets init be killed by a signal it does not handle
  if (name === 'CHLD' || name === 'URG' || name === 'WINCH' || name === 'CONT') {
    if (name === 'CONT') resume(sh, p)
    return notes
  }
  if (p.pid === sh.shellPid) {
    // an interactive bash ignores these. The rest would freeze or close the terminal, which the practice shell must not do
    if (['TERM', 'INT', 'QUIT', 'TSTP', 'TTIN', 'TTOU'].includes(name)) return notes
    notes.push('This practice shell cannot signal its own session: in a real terminal that would freeze or close the window.')
    return notes
  }
  if (name === 'STOP' || name === 'TSTP' || name === 'TTIN' || name === 'TTOU') {
    if (p.stat[0] !== 'T') {
      p.stat = 'T' + p.stat.slice(1)
      const job = sh.jobs.find((j) => j.pid === p.pid)
      if (job) {
        job.state = 'Stopped'
        job.seq = ++sh.jobTouch
        notes.push(jobLine(sh, job, 'Stopped'))
      }
    }
    return notes
  }
  if (name === 'HUP' && p.reloads) return notes // nginx re-reads its config instead of dying
  if (name !== 'KILL' && p.ignores?.includes(name)) return notes
  endProc(sh, p, sig, notes)
  return notes
}

/* ---------- docs ---------- */

export const procDocs = {
  ps: {
    short: 'report a snapshot of the current processes',
    synopsis: 'ps [aux | -ef | -u USER | -p PID]',
    desc: 'With no options, ps lists the processes of your current terminal. aux and -ef both list every process on the system (aux with CPU and memory columns, -ef with the parent PID). The list is a snapshot: run it again to see changes.',
    options: [
      ['aux', 'every process, with its owner, CPU and memory use'],
      ['-e', 'every process (same as -A)'],
      ['-f', 'full format: UID, PID, PPID (parent) and the whole command'],
      ['-u USER', 'only the processes owned by USER'],
      ['-p PID', 'only the process with this PID'],
    ],
  },
  top: {
    short: 'display the busiest processes',
    synopsis: 'top [-b] [-n COUNT] [-u USER] [-p PID]',
    desc: 'Show a summary of the system and the processes using the most CPU. In a real terminal top stays open and refreshes every few seconds: press q to quit. This practice shell prints one snapshot.',
    options: [
      ['-b', 'batch mode: plain text, for pipes and logs'],
      ['-n COUNT', 'stop after COUNT snapshots'],
      ['-u USER', 'only the processes of USER'],
      ['-p PID', 'only the process with this PID'],
    ],
  },
  kill: {
    short: 'send a signal to a process',
    synopsis: 'kill [-s SIGNAL | -SIGNAL] PID | %JOB ...',
    desc: 'Send a signal to each process. Without a signal name, kill sends TERM (15), a polite request to stop. KILL (9) cannot be ignored. Only the owner of a process, or root, may signal it.',
    options: [
      ['-l', 'list the signal names'],
      ['-9', 'send KILL (9): the process is ended at once, with no clean-up'],
      ['-STOP', 'pause the process (CONT continues it)'],
      ['-s NAME', 'send the signal NAME'],
    ],
  },
  sleep: {
    short: 'wait for a number of seconds',
    synopsis: 'sleep NUMBER[s|m|h|d]',
    desc: 'Pause for NUMBER seconds. It does nothing useful, which makes it a handy long-running program to practise job control on. The practice shell does not really wait.',
    options: [],
  },
  jobs: {
    short: 'list the jobs of this shell',
    synopsis: 'jobs [-l] [-p]',
    desc: 'List the background and stopped jobs started from this shell. + marks the current job and - the previous one.',
    options: [['-l', 'also show each process id'], ['-p', 'show only the process ids']],
  },
  bg: {
    short: 'continue a stopped job in the background',
    synopsis: 'bg [%JOB]',
    desc: 'Resume a stopped job, but leave it running in the background so the prompt stays free. With no argument, the current job (the one marked +).',
    options: [],
  },
  fg: {
    short: 'bring a job to the foreground',
    synopsis: 'fg [%JOB]',
    desc: 'Move a job to the foreground. In a real terminal the prompt does not come back until the job ends: Ctrl+C stops it, Ctrl+Z pauses it again. The practice shell cannot wait, so it presses Ctrl+C for you.',
    options: [],
  },
}

/* ---------- sleep ---------- */

export function parseSleep(args) {
  if (!args.length) return { error: ['sleep: missing operand', "Try 'sleep --help' for more information."] }
  for (const a of args) {
    if (!/^(\d+(\.\d+)?|\.\d+)[smhd]?$/.test(a)) {
      return { error: [`sleep: invalid time interval '${a}'`, "Try 'sleep --help' for more information."] }
    }
  }
  return { ok: true }
}

function sleepCommand(sh, args) {
  const r = parseSleep(args)
  return r.error ? err(...r.error) : { out: [] }
}

/* ---------- ps ---------- */

// the commands of the pipeline that is running right now are processes too: that is why
// `ps aux | grep node` also lists the grep itself
function transients(sh, running) {
  const out = []
  const now = wallSec(sh)
  for (const s of sh.siblings) {
    const self = s === sh.stage
    const make = (pid, user, name, text, stat) => ({
      pid, ppid: sh.shellPid, user, comm: name, cmd: text, tty: 'pts/0', stat,
      vsz: 8000 + name.length * 412, rss: 2200 + name.length * 130, shr: 1800, cpu: self && running === 'top' ? 0.3 : 0,
      cpuSecs: 0, start: now,
    })
    if (self && s.name === 'sudo') {
      out.push(make(s.pid, 'root', 'sudo', s.text, 'S+'))
      const inner = s.text.replace(/^sudo\s+(-u\s+\S+\s+)?/, '')
      const innerName = inner.split(/\s+/)[0]
      out.push(make(sh.nextPid++, getIdentity().name, innerName, inner, 'R+'))
    } else {
      out.push(make(s.pid, sh.user, s.name, s.text, self ? 'R+' : 'S+'))
    }
  }
  return out
}

const memPct = (p) => ((p.rss / MEM_KIB) * 100).toFixed(1)
const shortUser = (u) => (u.length > 8 ? u.slice(0, 7) + '+' : u)

function psError() {
  return err(
    'error: unsupported SysV option',
    '',
    'Usage:',
    ' ps [options]',
    '',
    " Try 'ps --help <simple|list|output|threads|misc|all>'",
    "  or 'ps --help <s|l|o|t|m|a>'",
    ' for additional help text.',
    '',
    'For more details see ps(1).'
  )
}

function psCommand(sh, args) {
  const me = getIdentity().name
  let fmt = null // 'user' | 'full' | null (the short default)
  let all = false
  let ttys = false
  let own = false
  let userSel = null
  let pidSel = null

  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (/^[aux]+$/.test(a) || a === '-aux') {
      // BSD style (aux, au, ax) has no dash. -aux is a common typo that real ps also reads this way
      for (const ch of a.replace('-', '')) {
        if (ch === 'a') ttys = true
        else if (ch === 'x') own = true
        else fmt = 'user'
      }
      continue
    }
    if (!a.startsWith('-') || a.startsWith('--') || a === '-') return psError()
    const letters = a.slice(1)
    for (let k = 0; k < letters.length; k++) {
      const ch = letters[k]
      if (ch === 'e' || ch === 'A') all = true
      else if (ch === 'f') fmt = fmt ?? 'full'
      else if (ch === 'a') ttys = true
      else if (ch === 'u' || ch === 'U' || ch === 'p') {
        const rest = letters.slice(k + 1)
        const value = rest !== '' ? rest : args[++i]
        if (value === undefined) return err(`ps: option requires an argument -- '${ch}'`)
        if (ch === 'p') {
          if (!/^\d+(,\d+)*$/.test(value)) return err(`error: process ID list syntax error`)
          pidSel = value.split(',').map(Number)
        } else userSel = value
        break
      } else return psError()
    }
  }

  const list = [...sh.procs, ...transients(sh, 'ps')]
  let sel
  if (pidSel) sel = list.filter((p) => pidSel.includes(p.pid))
  else if (userSel !== null) {
    const known = list.some((p) => p.user === userSel) || sh.accounts.users.some((u) => u.name === userSel)
    if (!known) return err(`error: user name does not exist`, '', 'Usage:', ' ps [options]')
    sel = list.filter((p) => p.user === userSel)
  } else if (all || (ttys && own)) sel = list
  else if (ttys) sel = list.filter((p) => p.tty !== '?')
  else if (own) sel = list.filter((p) => p.user === me)
  else sel = list.filter((p) => p.tty === 'pts/0' && p.user === me)
  sel.sort((a, b) => a.pid - b.pid)

  const now = wallSec(sh)
  if (fmt === 'user') {
    const vw = Math.max(6, ...sel.map((p) => String(p.vsz).length))
    const rw = Math.max(5, ...sel.map((p) => String(p.rss).length))
    const row = (user, pid, cpu, mem, vsz, rss, tty, stat, start, time, cmd) =>
      `${user.padEnd(8)} ${pid.padStart(7)} ${cpu.padStart(4)} ${mem.padStart(4)} ${vsz.padStart(vw)} ${rss.padStart(rw)} ${tty.padEnd(8)} ${stat.padEnd(4)} ${start.padEnd(5)} ${time.padStart(6)} ${cmd}`
    return {
      out: [
        row('USER', 'PID', '%CPU', '%MEM', 'VSZ', 'RSS', 'TTY', 'STAT', 'START', 'TIME', 'COMMAND'),
        ...sel.map((p) =>
          row(shortUser(p.user), String(p.pid), p.cpu.toFixed(1), memPct(p), String(p.vsz), String(p.rss), p.tty, p.stat, startLabel(p.start, now), timeMS(p.cpuSecs), p.cmd)
        ),
      ],
      fail: !sel.length,
    }
  }
  if (fmt === 'full') {
    const row = (uid, pid, ppid, c, stime, tty, time, cmd) =>
      `${uid.padEnd(8)} ${pid.padStart(7)} ${ppid.padStart(7)} ${c.padStart(2)} ${stime.padEnd(5)} ${tty.padEnd(8)} ${time.padStart(8)} ${cmd}`
    return {
      out: [
        row('UID', 'PID', 'PPID', 'C', 'STIME', 'TTY', 'TIME', 'CMD'),
        ...sel.map((p) =>
          row(shortUser(p.user), String(p.pid), String(p.ppid), String(Math.round(p.cpu)), startLabel(p.start, now), p.tty, timeHMS(p.cpuSecs), p.cmd)
        ),
      ],
      fail: !sel.length,
    }
  }
  const row = (pid, tty, time, cmd) => `${pid.padStart(7)} ${tty.padEnd(8)} ${time.padStart(8)} ${cmd}`
  return {
    out: [row('PID', 'TTY', 'TIME', 'CMD'), ...sel.map((p) => row(String(p.pid), p.tty, timeHMS(p.cpuSecs), p.comm))],
    fail: !sel.length,
  }
}

/* ---------- top ---------- */

function topCommand(sh, args) {
  let batch = false
  let userSel = null
  let pidSel = null
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (!a.startsWith('-') || a === '-' || a.startsWith('--')) return err(`top: unknown option '${a}'`, 'Usage: top [-b] [-n count] [-u user] [-p pid]')
    const letters = a.slice(1)
    for (let k = 0; k < letters.length; k++) {
      const ch = letters[k]
      if (ch === 'b') batch = true
      else if (ch === 'n' || ch === 'u' || ch === 'p' || ch === 'd') {
        const rest = letters.slice(k + 1)
        const value = rest !== '' ? rest : args[++i]
        if (value === undefined) return err(`top: option '${ch}' requires an argument`)
        if (ch === 'n' && !/^\d+$/.test(value)) return err(`top: bad iterations argument '${value}'`)
        if (ch === 'p') pidSel = Number(value)
        if (ch === 'u') userSel = value
        break
      } else if (!'cHiSs1'.includes(ch)) return err(`top: unknown option '${ch}'`, 'Usage: top [-b] [-n count] [-u user] [-p pid]')
    }
  }
  const list = [...sh.procs, ...transients(sh, 'top')]
  const now = wallSec(sh)

  // header: uptime, tasks, CPU, memory
  const up = now - BOOT
  const d = Math.floor(up / DAY)
  const h = Math.floor((up % DAY) / 3600)
  const m = Math.floor((up % 3600) / 60)
  const upText = `${d ? `${d} day${d > 1 ? 's' : ''}, ` : ''}${h ? `${h}:${p2(m)}` : `${m} min`}`
  const count = (c) => list.filter((p) => p.stat[0] === c).length
  const { us, sy, wa, si, id } = cpuShares(list)
  const cpu = (n) => n.toFixed(1).padStart(5)
  const mem = memInfo(sh)
  const mib = (n) => n.toFixed(1).padStart(8)

  const out = [
    `top - ${clockHMS(now)} up ${upText},  2 users,  load average: ${LOAD_AVERAGE}`,
    `Tasks: ${String(list.length).padStart(3)} total, ${String(count('R')).padStart(3)} running, ${String(count('S')).padStart(3)} sleeping, ${String(count('T')).padStart(3)} stopped, ${String(count('Z')).padStart(3)} zombie`,
    `%Cpu(s):${cpu(us)} us,${cpu(sy)} sy,${cpu(0)} ni,${cpu(id)} id,${cpu(wa)} wa,${cpu(0)} hi,${cpu(si)} si,${cpu(0)} st`,
    `MiB Mem :${mib(mem.total)} total,${mib(mem.free)} free,${mib(mem.used)} used,${mib(mem.cache)} buff/cache`,
    `MiB Swap:${mib(mem.swapTotal)} total,${mib(mem.swapTotal)} free,${mib(0)} used.${mib(mem.avail)} avail Mem `,
    '',
  ]
  const row = (pid, user, pr, ni, virt, res, shr, s, c, mm, time, cmd) =>
    `${pid.padStart(7)} ${user.padEnd(9)} ${pr.padStart(2)} ${ni.padStart(3)} ${virt.padStart(7)} ${res.padStart(6)} ${shr.padStart(6)} ${s} ${c.padStart(5)} ${mm.padStart(5)} ${time.padStart(9)} ${cmd}`
  out.push(row('PID', 'USER', 'PR', 'NI', 'VIRT', 'RES', 'SHR', 'S', '%CPU', '%MEM', 'TIME+', 'COMMAND'))

  let rows = list.filter((p) => (userSel === null || p.user === userSel) && (pidSel === null || p.pid === pidSel))
  rows.sort((a, b) => b.cpu - a.cpu || a.pid - b.pid)
  if (!batch) rows = rows.slice(0, 10) // a real top shows as many rows as the window has lines
  for (const p of rows) {
    out.push(row(String(p.pid), shortUser(p.user), '20', '0', String(p.vsz), String(p.rss), String(p.shr), p.stat[0], p.cpu.toFixed(1), memPct(p), timeTop(p.cpuSecs), p.comm))
  }
  if (!batch) out.push('', '(a real top stays open and refreshes every 3 seconds: press q to quit. Try top -b -n 1 for the plain-text form.)')
  return { out }
}

/* ---------- kill ---------- */

function listSignals(args) {
  if (args.length) {
    const out = []
    for (const a of args) {
      if (/^\d+$/.test(a)) {
        const n = Number(a) > 128 ? Number(a) - 128 : Number(a)
        if (n < 1 || n > SIGNALS.length) return err(`bash: kill: ${a}: invalid signal specification`)
        out.push(SIGNALS[n - 1])
      } else {
        const s = parseSignal(a)
        if (!s || s.num === 0) return err(`bash: kill: ${a}: invalid signal specification`)
        out.push(String(s.num))
      }
    }
    return { out }
  }
  const cells = SIGNALS.map((n, i) => `${String(i + 1).padStart(2)}) SIG${n}`)
  const rows = []
  for (let i = 0; i < cells.length; i += 5) rows.push(cells.slice(i, i + 5).map((c) => c.padEnd(15)).join('').trimEnd())
  return { out: rows }
}

function killCommand(sh, args) {
  const usage = 'kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]'
  if (!args.length) return err(usage)
  if (args[0] === '-l' || args[0] === '-L') return listSignals(args.slice(1))

  let sig = { num: 15, name: 'TERM' }
  let i = 0
  while (i < args.length && args[i].startsWith('-') && args[i].length > 1) {
    const a = args[i]
    if (a === '--') {
      i++
      break
    }
    if (a === '-s' || a === '-n') {
      if (args[i + 1] === undefined) return err(`bash: kill: ${a}: option requires an argument`)
      const s = parseSignal(args[i + 1])
      if (!s) return err(`bash: kill: ${args[i + 1]}: invalid signal specification`)
      sig = s
      i += 2
      continue
    }
    const s = parseSignal(a.slice(1))
    if (!s) return err(`bash: kill: ${a.slice(1)}: invalid signal specification`)
    sig = s
    i++
  }
  const targets = args.slice(i)
  if (!targets.length) return err(usage)

  const me = getIdentity().name
  const out = []
  let failed = false
  for (const t of targets) {
    let target
    if (t.startsWith('%')) {
      const job = findJob(sh, t)
      if (!job) {
        out.push(`bash: kill: ${t}: no such job`)
        failed = true
        continue
      }
      target = sh.procs.find((p) => p.pid === job.pid)
    } else if (/^\d+$/.test(t)) {
      target = sh.procs.find((p) => p.pid === Number(t))
      if (!target) {
        out.push(`bash: kill: (${t}) - No such process`)
        failed = true
        continue
      }
    } else {
      out.push(`bash: kill: ${t}: arguments must be process or job IDs`)
      failed = true
      continue
    }
    if (!isRoot() && target.user !== me) {
      out.push(`bash: kill: (${target.pid}) - Operation not permitted`)
      failed = true
      continue
    }
    if (sig.num === 0) continue // signal 0 only checks that the process exists
    out.push(...deliver(sh, target, sig))
  }
  return { out, fail: failed }
}

/* ---------- jobs, bg, fg ---------- */

function jobsCommand(sh, args) {
  let long = false
  let pidsOnly = false
  for (const a of args) {
    if (a === '-l') long = true
    else if (a === '-p') pidsOnly = true
    else return err(`bash: jobs: ${a}: invalid option`, 'jobs: usage: jobs [-lnprs] [jobspec ...] or jobs -x command [args]')
  }
  const jobs = [...sh.jobs].sort((a, b) => a.id - b.id)
  if (pidsOnly) return { out: jobs.map((j) => String(j.pid)) }
  return { out: jobs.map((j) => jobLine(sh, j, j.state, long)) }
}

const jobSpec = (a) => (/^\d+$/.test(a) ? '%' + a : a)

function bgCommand(sh, args) {
  const job = args.length ? findJob(sh, jobSpec(args[0])) : findJob(sh, '%+')
  if (!job) return err(args.length ? `bash: bg: ${args[0]}: no such job` : 'bash: bg: current: no such job')
  if (job.state === 'Running') return err(`bash: bg: job ${job.id} already in background`)
  const p = sh.procs.find((x) => x.pid === job.pid)
  if (p) p.stat = 'S' + p.stat.slice(1)
  job.state = 'Running'
  job.seq = ++sh.jobTouch
  return { out: [`[${job.id}]${jobMark(sh, job)} ${job.cmd} &`] }
}

function fgCommand(sh, args) {
  const job = args.length ? findJob(sh, jobSpec(args[0])) : findJob(sh, '%+')
  if (!job) return err(args.length ? `bash: fg: ${args[0]}: no such job` : 'bash: fg: current: no such job')
  // a real fg would now wait for the job; the practice shell cannot, so it presses Ctrl+C for you
  sh.jobs = sh.jobs.filter((j) => j !== job)
  sh.procs = sh.procs.filter((p) => p.pid !== job.pid)
  return { out: [job.cmd, '^C'] }
}

export const procCommands = {
  ps: psCommand,
  top: topCommand,
  kill: killCommand,
  sleep: sleepCommand,
  jobs: jobsCommand,
  bg: bgCommand,
  fg: fgCommand,
}
