// Scheduled jobs: crontab, at, atq, atrm.
// Crontabs and at jobs live on the shell (sh.crontabs, sh.atJobs). Nothing is ever run: this
// practice shell has no real clock to wait for, so a job is only stored, listed and removed.
// Installing a crontab does write a RELOAD line to the journal, the way the real cron does.

import { getNode, resolve } from './fs'
import { getIdentity, isRoot } from './identity'
import { findUser } from './usersops'
import { canRead } from './util'
import { wallSec } from './procops'

const err = (...lines) => ({ out: lines, fail: true })
const DAY = 86400

/* ---------- docs for --help and man ---------- */

export const schedDocs = {
  crontab: {
    short: 'maintain crontab files for individual users',
    synopsis: 'crontab [-u USER] FILE | - | -l | -r | -e',
    desc: 'A crontab is your list of timed jobs. Each line has five time fields (minute, hour, day of month, month, day of week) and then a command. crontab FILE installs FILE as your list, replacing the old one, and crontab - reads the new list from standard input. In this practice shell -e only explains itself: typing in an editor is not simulated.',
    options: [
      ['-l', 'list your crontab'],
      ['-r', 'remove your crontab (no questions asked)'],
      ['-e', 'edit your crontab in an editor'],
      ['-u USER', 'act on the crontab of USER (root only)'],
      ['-', 'read the new crontab from standard input'],
    ],
  },
  at: {
    short: 'run commands once, at a given time',
    synopsis: 'at [-f FILE] TIME   |   at -l   |   at -d JOB',
    desc: 'Read commands from standard input (or from FILE) and run them once, later, at TIME. TIME can be a clock time (17:30, 5pm, noon, midnight), a time with a day (09:00 tomorrow, 14:00 Dec 25) or relative (now + 30 minutes). The practice shell stores the job but does not wait for it to run.',
    options: [
      ['-f FILE', 'read the commands from FILE instead of standard input'],
      ['-l', 'list your pending jobs (the same as atq)'],
      ['-d JOB', 'delete a job (the same as atrm)'],
      ['-c JOB', 'print the commands of a job'],
    ],
  },
  atq: {
    short: 'list the pending at jobs',
    synopsis: 'atq',
    desc: 'List the jobs that at has queued: the job number, when it will run, the queue letter and who owns it. Root sees everyone\u2019s jobs.',
    options: [],
  },
  atrm: {
    short: 'delete an at job',
    synopsis: 'atrm JOB...',
    desc: 'Remove the queued at jobs with these numbers, so they never run. Find the numbers with atq.',
    options: [],
  },
}

/* ---------- cron lines ---------- */

const FIELDS = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day-of-month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], base: 1 },
  { name: 'day-of-week', min: 0, max: 7, names: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], base: 0 },
]
const MACROS = ['reboot', 'yearly', 'annually', 'monthly', 'weekly', 'daily', 'midnight', 'hourly']

// "*", "5", "1-5", "*/15", "1-5/2", "mon,wed,fri": true when every part of a field is valid
function validField(text, spec) {
  const num = (s) => {
    if (/^\d+$/.test(s)) return Number(s)
    const i = spec.names ? spec.names.indexOf(s.toLowerCase()) : -1
    return i >= 0 ? i + spec.base : null
  }
  return text.split(',').every((part) => {
    const [range, step, extra] = part.split('/')
    if (extra !== undefined) return false
    if (step !== undefined && (!/^\d+$/.test(step) || Number(step) < 1)) return false
    if (range === '*') return true
    const [a, b, more] = range.split('-')
    if (more !== undefined) return false
    const lo = num(a)
    const hi = b === undefined ? lo : num(b)
    return lo !== null && hi !== null && lo >= spec.min && hi <= spec.max && lo <= hi
  })
}

// returns the error text for one crontab line, or null when it is fine
function lineError(line) {
  const text = line.trim()
  if (!text || text.startsWith('#')) return null
  if (/^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(text)) return null // MAILTO=..., PATH=...
  if (text.startsWith('@')) {
    const m = /^@(\w+)\s+(\S.*)$/.exec(text)
    if (!m || !MACROS.includes(m[1])) return 'bad minute'
    return null
  }
  const words = text.split(/\s+/)
  for (let i = 0; i < 5; i++) {
    if (words[i] === undefined) return `bad ${FIELDS[i].name}`
    if (!validField(words[i], FIELDS[i])) return `bad ${FIELDS[i].name}`
  }
  return words.length < 6 ? 'bad command' : null
}

// the lines of a crontab text, or the error report for the first bad line
function checkCrontab(lines, fileName) {
  for (let i = 0; i < lines.length; i++) {
    const e = lineError(lines[i])
    if (e) return [`"${fileName}":${i + 1}: ${e}`, "errors in crontab file, can't install."]
  }
  return null
}

/* ---------- state ---------- */

export function createSchedState() {
  return {
    crontabs: {}, // user name -> array of lines (no entry means no crontab)
    atJobs: [], // { id, t, cmd: [lines], user }
    nextAtId: 1,
  }
}

/* ---------- crontab ---------- */

const CRON_USAGE = [
  'crontab: usage error: file name must be specified for replace',
  'usage:\tcrontab [-u user] file',
  '\tcrontab [ -u user ] [ -i ] { -e | -l | -r }',
  '\t\t(default operation is replace, per 1003.2)',
  '\t-e\t(edit user\'s crontab)',
  '\t-l\t(list user\'s crontab)',
  '\t-r\t(delete user\'s crontab)',
  '\t-i\t(prompt before deleting user\'s crontab)',
]

function crontabCommand(sh, args, stdin) {
  let action = null
  let who = getIdentity().name
  const rest = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '-u') {
      if (args[i + 1] === undefined) return err("crontab: option requires an argument -- 'u'", ...CRON_USAGE)
      who = args[++i]
    } else if (a === '-l' || a === '-r' || a === '-e') {
      if (action && action !== a) return err(...CRON_USAGE)
      action = a
    } else if (a === '-i') continue
    else if (a === '-' || !a.startsWith('-')) rest.push(a)
    else return err(`crontab: invalid option -- '${a.replace(/^-+/, '')}'`, ...CRON_USAGE)
  }
  if (who !== getIdentity().name) {
    if (!isRoot()) return err(`must be privileged to use -u`)
    if (!findUser(sh, who)) return err(`crontab: user \`${who}' unknown`)
  }
  if (action && rest.length) return err(...CRON_USAGE)
  const mine = sh.crontabs[who] ?? null

  if (action === '-l') return mine ? { out: [...mine] } : err(`no crontab for ${who}`)
  if (action === '-r') {
    if (!mine) return err(`no crontab for ${who}`)
    delete sh.crontabs[who]
    return { out: [] }
  }
  if (action === '-e') {
    const out = mine ? [] : [`no crontab for ${who} - using an empty one`]
    out.push(
      'A real crontab -e now opens your editor (nano or vim) on the crontab.',
      `(practice shell: typing and saving in an editor is not simulated. Install lines with: echo "30 2 * * * /home/dev/projects/scripts/backup.sh" | crontab -   or put them in a file and run: crontab FILE)`
    )
    return { out }
  }

  // replace: crontab FILE, or crontab - for standard input
  if (!rest.length) return err(...CRON_USAGE)
  const src = rest[0]
  let lines
  let shown = src
  if (src === '-') {
    if (stdin === null) return err('crontab: nothing to read. Pipe the lines in, for example: echo "30 2 * * * /home/dev/projects/scripts/backup.sh" | crontab -')
    lines = [...stdin]
    shown = '-'
  } else {
    const node = getNode(sh.fs, resolve(sh.cwd, src))
    if (!node) return err(`${src}: No such file or directory`)
    if (node.type === 'dir') return err(`${src}: Is a directory`)
    if (!canRead(node)) return err(`${src}: Permission denied`)
    lines = node.content === '' ? [] : node.content.replace(/\n$/, '').split('\n')
  }
  lines = lines.map((l) => (typeof l === 'string' ? l : l.map((s) => s.t).join('')))
  const bad = checkCrontab(lines, shown)
  if (bad) return err(...bad)
  sh.crontabs[who] = lines
  const cron = sh.services?.cron
  if (cron) sh.journal.push({ t: wallSec(sh), ident: 'cron', pid: cron.mainPid, unit: 'cron.service', prio: 6, msg: `(${who}) RELOAD (crontabs/${who})` })
  return { out: [] }
}

/* ---------- at ---------- */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH_FULL = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const DAY_FULL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const UNIT_SECS = { minute: 60, min: 60, hour: 3600, day: DAY, week: 7 * DAY }
const GARBLED = err('Garbled time')

// seconds since Mon 2026-12-14 00:00:00 (the same scale as wallSec) -> "Mon Dec 14 17:30:00 2026"
function dateText(t) {
  const d = new Date(Date.UTC(2026, 11, 14) + t * 1000)
  const p = (n) => String(n).padStart(2, '0')
  return `${DAY_FULL[d.getUTCDay()]} ${MONTH_FULL[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, ' ')} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} ${d.getUTCFullYear()}`
}

// parses what follows `at`. returns { t } or { error } (an err() result)
function parseAtTime(words, now) {
  const w = words.join(' ').toLowerCase().replace(/\+/g, ' + ').split(/\s+/).filter(Boolean)
  if (!w.length) return { error: GARBLED }
  let i = 0
  const today = Math.floor(now / DAY) * DAY
  let clock = null // seconds into the day
  let day = null // seconds at the start of the chosen day
  let base = null

  const first = w[0]
  if (first === 'now') {
    base = now
    i++
  } else if (first === 'noon') {
    clock = 12 * 3600
    i++
  } else if (first === 'midnight') {
    clock = 0
    i++
  } else if (first === 'teatime') {
    clock = 16 * 3600
    i++
  } else {
    let m
    let h
    let min
    let suffix = null
    if ((m = /^(\d{1,2}):(\d{2})(am|pm)?$/.exec(first))) [h, min, suffix] = [Number(m[1]), Number(m[2]), m[3] ?? null]
    else if ((m = /^(\d{1,2})(am|pm)$/.exec(first))) [h, min, suffix] = [Number(m[1]), 0, m[2]]
    else if ((m = /^(\d{2})(\d{2})$/.exec(first))) [h, min] = [Number(m[1]), Number(m[2])]
    else if ((m = /^(\d{1,2})$/.exec(first))) [h, min] = [Number(m[1]), 0]
    else return { error: GARBLED }
    if (suffix) {
      if (h < 1 || h > 12) return { error: GARBLED }
      h = (h % 12) + (suffix === 'pm' ? 12 : 0)
    }
    if (h > 23 || min > 59) return { error: GARBLED }
    clock = h * 3600 + min * 60
    i++
  }

  // an optional day: today, tomorrow, a weekday name, or "dec 25 [2026]"
  if (w[i] === 'today') i++
  else if (w[i] === 'tomorrow') {
    day = today + DAY
    i++
  } else if (DAY_NAMES.includes(w[i]?.slice(0, 3)) && w[i].length >= 3 && /^[a-z]+$/.test(w[i])) {
    const target = DAY_NAMES.indexOf(w[i].slice(0, 3))
    const cur = new Date(Date.UTC(2026, 11, 14) + today * 1000).getUTCDay()
    day = today + (((target - cur + 7) % 7) || 7) * DAY
    i++
  } else if (MONTHS.includes(w[i]?.slice(0, 3)) && /^\d{1,2}$/.test(w[i + 1] ?? '')) {
    const mo = MONTHS.indexOf(w[i].slice(0, 3))
    const dd = Number(w[i + 1])
    let yr = 2026
    i += 2
    if (/^\d{4}$/.test(w[i] ?? '')) yr = Number(w[i++])
    const secs = (Date.UTC(yr, mo, dd) - Date.UTC(2026, 11, 14)) / 1000
    if (dd < 1 || dd > 31) return { error: GARBLED }
    day = secs
  }

  let t
  if (base !== null) t = base
  else {
    t = (day ?? today) + clock
    if (day === null && t <= now) t += DAY // that time has gone today: it means tomorrow
  }

  // an optional increment: + 30 minutes
  if (w[i] === '+') {
    const n = w[i + 1]
    const unit = (w[i + 2] ?? '').replace(/s$/, '')
    if (!/^\d+$/.test(n ?? '') || !UNIT_SECS[unit]) return { error: GARBLED }
    t += Number(n) * UNIT_SECS[unit]
    i += 3
  }
  if (i < w.length) return { error: GARBLED }
  t = Math.floor(t / 60) * 60 // at works to the minute
  return { t }
}

const AT_USAGE = [
  'Usage: at [-V] [-q x] [-f file] [-mMlbv] timespec ...',
  '       at [-V] [-q x] [-f file] [-mMkv] [-t time]',
  '       atq [-V] [-q x]',
  '       atrm [-V] job ...',
  '       batch',
]

function listJobs(sh) {
  const me = getIdentity().name
  const jobs = sh.atJobs.filter((j) => isRoot() || j.user === me).sort((a, b) => a.id - b.id)
  return { out: jobs.map((j) => `${j.id}\t${dateText(j.t)} a ${j.user}`) }
}

function removeJobs(sh, ids) {
  const me = getIdentity().name
  const out = []
  let failed = false
  for (const raw of ids) {
    const job = /^\d+$/.test(raw) ? sh.atJobs.find((j) => j.id === Number(raw) && (isRoot() || j.user === me)) : null
    if (!job) {
      out.push(`Cannot find jobid ${raw}`)
      failed = true
    } else sh.atJobs = sh.atJobs.filter((j) => j !== job)
  }
  return { out, fail: failed }
}

function atCommand(sh, args, stdin) {
  let mode = 'add'
  let file = null
  const words = []
  const ids = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '-l') mode = 'list'
    else if (a === '-d' || a === '-r') mode = 'remove'
    else if (a === '-c') mode = 'show'
    else if (a === '-f') {
      if (args[i + 1] === undefined) return err("at: option requires an argument -- 'f'", ...AT_USAGE)
      file = args[++i]
    } else if (a === '-m' || a === '-v' || a === '-M') continue
    else if (a.startsWith('-') && a.length > 1 && !/^-\d/.test(a)) return err(`at: invalid option -- '${a.replace(/^-+/, '')}'`, ...AT_USAGE)
    else if (mode === 'add') words.push(a)
    else ids.push(a)
  }
  if (mode === 'list') return listJobs(sh)
  if (mode === 'remove') return ids.length ? removeJobs(sh, ids) : err(...AT_USAGE)
  if (mode === 'show') {
    if (!ids.length) return err(...AT_USAGE)
    const me = getIdentity().name
    const job = sh.atJobs.find((j) => j.id === Number(ids[0]) && (isRoot() || j.user === me))
    if (!job) return err(`Cannot find jobid ${ids[0]}`)
    return {
      out: ['#!/bin/sh', `# atrun uid=1000 gid=1000`, `# mail ${job.user} 0`, 'umask 22', `cd ${sh.home} || {`, "\t echo 'Execution directory inaccessible' >&2", '\t exit 1', '}', ...job.cmd],
    }
  }

  if (!words.length) return err(...AT_USAGE)
  const parsed = parseAtTime(words, wallSec(sh))
  if (parsed.error) return parsed.error
  if (parsed.t < wallSec(sh) - 59) return err('at: refusing to create job destined in the past')

  let cmd
  if (file !== null) {
    const node = getNode(sh.fs, resolve(sh.cwd, file))
    if (!node) return err(`at: ${file}: No such file or directory`)
    if (node.type === 'dir') return err(`at: ${file}: Is a directory`)
    if (!canRead(node)) return err(`at: ${file}: Permission denied`)
    cmd = node.content === '' ? [] : node.content.replace(/\n$/, '').split('\n')
  } else if (stdin !== null) {
    cmd = stdin.map((l) => (typeof l === 'string' ? l : l.map((s) => s.t).join('')))
  } else {
    return {
      out: [
        'warning: commands will be executed using /bin/sh',
        'at> ',
        `(practice shell: the at> prompt cannot take typed lines here. Pipe the command in instead, for example: echo "/home/dev/projects/scripts/backup.sh" | at ${words.join(' ')})`,
      ],
    }
  }
  const job = { id: sh.nextAtId++, t: parsed.t, cmd, user: getIdentity().name }
  sh.atJobs.push(job)
  return { out: ['warning: commands will be executed using /bin/sh', `job ${job.id} at ${dateText(job.t)}`] }
}

export const schedCommands = {
  crontab: crontabCommand,
  at: atCommand,
  atq: (sh, args) => (args.length ? err(...AT_USAGE) : listJobs(sh)),
  atrm: (sh, args) => (args.length ? removeJobs(sh, args) : err(...AT_USAGE)),
}
