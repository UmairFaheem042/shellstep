// System setup: package management (apt, apt-get, dpkg, dnf), disks (lsblk, mount, umount) and
// shell configuration (export, unset, env, printenv, alias, unalias, source, type, command, exec,
// bash, sh, tee).
//
// Everything is a fixed, deterministic fake (Watch mode replays it):
//  - packages: a small catalog. Installing really adds the program to /usr/bin (so `which` finds it),
//    but the program itself only prints its version (see packageBinary). Nothing is downloaded.
//  - disks: lsblk and mount read one device table and sh.mounts, the same list df reads. mount really
//    swaps the contents of the mount-point folder for the contents of the disk, and umount puts it back.
//  - shell: variables live in sh.shVars on top of computed defaults (HOME, USER, PATH...), aliases in
//    sh.shAliases. `bash` / `exec bash` stand in for a new terminal window: everything set so far is
//    forgotten and ~/.bashrc is read again. bash -c is a child shell: it sees only what was exported.

import { getNode, newDir, newFile, resolve, splitPath } from './fs'
import { isRoot } from './identity'
import { DISKS } from './monops'
import { canRead, canWrite, human, stamp } from './util'

const err = (...lines) => ({ out: lines, fail: true })

/* ---------- builtins: the names bash handles itself ---------- */

export const SHELL_BUILTINS = new Set([
  'cd', 'pwd', 'echo', 'umask', 'exit', 'help', 'kill', 'jobs', 'bg', 'fg',
  'export', 'unset', 'alias', 'unalias', 'source', '.', 'type', 'command', 'exec',
])

/* ---------- docs for --help and man ---------- */

export const setupDocs = {
  apt: {
    short: 'command-line package manager',
    synopsis: 'apt [-y] update | upgrade | install PKG... | remove PKG... | purge PKG... | autoremove | search TEXT | show PKG | list [--installed|--upgradable]',
    desc: 'Install, update and remove software from the distribution\u2019s repositories (Debian, Ubuntu). update refreshes the catalog of what is available, upgrade installs newer versions of what you already have. Changing anything needs root (use sudo). Asked a question (Do you want to continue? [Y/n]) the practice shell answers Y for you; -y skips the question.',
    options: [
      ['update', 'refresh the list of available packages'],
      ['upgrade', 'install newer versions of installed packages'],
      ['install', 'install packages, and what they depend on'],
      ['remove', 'remove packages but keep their configuration'],
      ['purge', 'remove packages and their configuration'],
      ['autoremove', ' remove dependencies nothing needs any more'],
      ['search', 'search names and descriptions'],
      ['show', 'show the details of a package'],
      ['list', 'list packages (--installed, --upgradable)'],
      ['-y', 'answer yes to every question'],
    ],
  },
  'apt-get': {
    short: 'APT package handling utility: the script-friendly front end',
    synopsis: 'apt-get [-y] update | upgrade | install PKG... | remove PKG... | purge PKG... | autoremove',
    desc: 'The older, steadier front end to the same package system as apt. It has no search, show or list (those are apt-cache and apt), and its output does not change between releases, which is why scripts use it.',
    options: [['-y', 'answer yes to every question']],
  },
  dpkg: {
    short: 'package manager for Debian-based systems',
    synopsis: 'dpkg -l [PATTERN] | dpkg -s PACKAGE',
    desc: 'The low-level tool that apt calls. It knows what is installed but cannot download anything and does not resolve dependencies. In this practice shell only the two questions are answered: -l lists installed packages and -s shows the status of one.',
    options: [
      ['-l', 'list installed packages (a pattern may use *)'],
      ['-s', 'show the status of a package'],
    ],
  },
  dnf: {
    short: 'package manager for Fedora and RHEL (practice version)',
    synopsis: 'dnf [-y] install PKG... | remove PKG... | upgrade | search TEXT | info PKG | list [installed|available|updates] | check-update',
    desc: 'The Fedora and RHEL counterpart of apt. Ubuntu does not ship it: the practice shell fakes it over the same package list so you can compare the two. Names and versions are illustrative, and the default answer to Is this ok [y/N] is No, so without -y a bare Enter cancels.',
    options: [
      ['install', 'install packages'],
      ['remove', 'remove packages'],
      ['upgrade', 'install newer versions of what is installed'],
      ['search', 'search names and summaries'],
      ['info', 'show the details of a package'],
      ['list', 'list installed, available or updatable packages'],
      ['check-update', ' show which packages have updates'],
      ['-y', 'answer yes to every question'],
    ],
  },
  mount: {
    short: 'mount a file system',
    synopsis: 'mount [-t TYPE] [-o OPTIONS] DEVICE DIR  |  mount DIR  |  mount -a  |  mount',
    desc: 'Attach the file system on DEVICE to the folder DIR (the mount point). What is in DIR is hidden until it is unmounted. With only DIR, the line for it is looked up in /etc/fstab; -a mounts everything in /etc/fstab that is not mounted yet. With no arguments it lists what is mounted. Mounting needs root. Options are recorded and shown, but ro is not enforced in this practice shell.',
    options: [
      ['-t TYPE', 'the file system type (ext4, vfat...), or filter the list'],
      ['-o OPTS', 'comma-separated options: ro, rw, noexec, nosuid, remount...'],
      ['-a', 'mount everything in /etc/fstab'],
    ],
  },
  umount: {
    short: 'unmount a file system',
    synopsis: 'umount DIR|DEVICE...',
    desc: 'Detach a mounted file system. It fails with "target is busy" while any program (or your own shell) is still inside it. The command is umount, with no n.',
    options: [],
  },
  lsblk: {
    short: 'list block devices',
    synopsis: 'lsblk [-f] [-l] [-n] [-d] [-o COLUMNS] [DEVICE]...',
    desc: 'Show the disks and their partitions as a tree, with their sizes and where they are mounted. -f adds the file system type, label, UUID and free space.',
    options: [
      ['-f', 'file system information: type, label, UUID, free space'],
      ['-l', 'list instead of a tree'],
      ['-n', 'no heading line'],
      ['-d', 'disks only, not their partitions'],
      ['-o COLS', 'choose columns: NAME,SIZE,TYPE,FSTYPE,UUID,LABEL,MOUNTPOINTS...'],
    ],
  },
  export: {
    short: 'mark variables to be passed to child programs',
    synopsis: 'export [-p] [NAME[=VALUE]]...',
    desc: 'A variable you set is private to the shell. export puts it in the environment, so programs started from here (and child shells) can read it. With no arguments it lists everything exported.',
    options: [['-p', 'list the exported variables'], ['-n', 'stop exporting a variable']],
  },
  unset: { short: 'remove a variable', synopsis: 'unset NAME...', desc: 'Forget a variable. Reading it afterwards gives an empty string.', options: [] },
  env: {
    short: 'show the environment, or run a command with changed variables',
    synopsis: 'env [NAME=VALUE]... [COMMAND [ARG]...]',
    desc: 'With no arguments, print every exported variable, one NAME=value per line. With NAME=VALUE and a command, run the command with those variables set, for that run only.',
    options: [],
  },
  printenv: {
    short: 'print environment variables',
    synopsis: 'printenv [NAME]...',
    desc: 'With no arguments print the whole environment. With names, print just the values (nothing at all for a variable that is not exported).',
    options: [],
  },
  alias: {
    short: 'define or show aliases',
    synopsis: "alias [NAME[='COMMAND']]...",
    desc: 'An alias is a short name that the shell swaps for a longer command, only for the first word of a command. With no arguments, list the aliases. Aliases last until the shell closes, unless you put them in ~/.bashrc.',
    options: [],
  },
  unalias: { short: 'remove aliases', synopsis: 'unalias [-a] NAME...', desc: 'Remove the named aliases (-a removes all).', options: [['-a', 'remove every alias']] },
  source: {
    short: 'run the commands of a file in this shell',
    synopsis: 'source FILE   (or: . FILE)',
    desc: 'Read FILE and run each line in the current shell, so what it sets (variables, aliases, PATH) stays. This is how you apply a change to ~/.bashrc without opening a new terminal.',
    options: [],
  },
  type: {
    short: 'say how a command name would be read',
    synopsis: 'type NAME...',
    desc: 'Tell whether NAME is an alias, a shell builtin or a program on disk, and where. Unlike which, it also knows about aliases and builtins.',
    options: [],
  },
  command: {
    short: 'run a command, or look one up',
    synopsis: 'command [-v] NAME [ARG]...',
    desc: 'command NAME runs NAME while skipping aliases. command -v NAME prints what NAME would run (nothing, and a failed exit, if it is not found): the usual way to test whether a program is installed.',
    options: [['-v', 'print what the name resolves to']],
  },
  exec: {
    short: 'replace the shell with another program',
    synopsis: 'exec bash',
    desc: 'In this practice shell only exec bash is understood: it starts a fresh shell, like a new terminal window (see bash).',
    options: [],
  },
  bash: {
    short: 'GNU Bourne-Again SHell',
    synopsis: 'bash [-c STRING | FILE]',
    desc: 'bash -c STRING runs STRING in a child shell: it sees only the exported variables, no aliases, and nothing it sets comes back. bash FILE runs a script the same way. With no arguments a nested shell is not simulated: bash here stands in for opening a new terminal window. Every alias and variable you set is forgotten, then ~/.bashrc is read again.',
    options: [['-c STRING', 'run STRING as a command line']],
  },
  sh: { short: 'the plain POSIX shell', synopsis: 'sh [-c STRING | FILE]', desc: 'On Ubuntu this is dash; in this practice shell it behaves like bash -c (see bash).', options: [['-c STRING', 'run STRING as a command line']] },
  tee: {
    short: 'read standard input and write it to a file and to the screen',
    synopsis: 'tee [-a] FILE...',
    desc: 'Copy what comes in on a pipe into each FILE and also print it. -a appends instead of replacing. With sudo it is how you write into a root-owned file from a pipe: echo LINE | sudo tee -a /etc/fstab.',
    options: [['-a', 'append to the files, do not overwrite']],
  },
}

/* ---------- state ---------- */

// the shell's own mounts, with the options mount prints for them
const BASE_OPTS = {
  '/dev': 'rw,nosuid,relatime,size=3990820k,nr_inodes=997705,mode=755,inode64',
  '/run': 'rw,nosuid,nodev,noexec,relatime,size=401828k,mode=755,inode64',
  '/': 'rw,relatime',
  '/dev/shm': 'rw,nosuid,nodev,inode64',
  '/run/lock': 'rw,nosuid,nodev,noexec,relatime,size=5120k,inode64',
  '/boot/efi': 'rw,relatime,fmask=0077,dmask=0077,codepage=437,iocharset=iso8859-1,shortname=mixed,errors=remount-ro',
  '/run/user/1000': 'rw,nosuid,nodev,relatime,size=401828k,nr_inodes=200914,mode=700,uid=1000,gid=1000,inode64',
}

const PACKAGE_FILES_BASE = 74321 // "files and directories currently installed" before anything is added

export function createSetupState() {
  const installed = {}
  for (const [name, ver] of BASE_PACKAGES) installed[name] = { ver, auto: false }
  return {
    shVars: {}, // variables set or changed by the user: name -> { value, exported }
    hiddenVars: new Set(), // default variables removed with unset
    shAliases: {}, // alias name -> text
    inScript: false, // true while a script or child shell runs: aliases are not expanded there
    pkg: { installed, updated: false }, // updated: apt update has been run
    mounts: DISKS.map((d) => ({ ...d, opts: BASE_OPTS[d.mount] ?? 'rw,relatime', system: true })),
    devRoots: {}, // device -> the root folder of the file system on it (kept between mounts)
    mountStash: {}, // mount point -> the folder that was there before the mount hid it
  }
}

/* ---------- environment variables ---------- */

export const DEFAULT_PATH = '/usr/local/bin:/usr/bin:/bin'
const BASE_ORDER = ['SHELL', 'PWD', 'LOGNAME', 'HOME', 'LANG', 'TERM', 'USER', 'SHLVL', 'PATH']
const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/

function baseValues(sh) {
  return { SHELL: '/bin/bash', PWD: sh.cwd, LOGNAME: sh.user, HOME: sh.home, LANG: 'en_US.UTF-8', TERM: 'xterm-256color', USER: sh.user, SHLVL: '1', PATH: DEFAULT_PATH }
}

// every variable the shell can expand ($NAME), exported or not
export function envMap(sh) {
  const out = { HOSTNAME: 'linux', ...baseValues(sh) }
  for (const n of sh.hiddenVars) delete out[n]
  for (const [n, v] of Object.entries(sh.shVars)) if (n !== 'PWD') out[n] = v.value ?? ''
  return out
}

// the exported variables, in the order env prints them
function exportedList(sh) {
  const base = baseValues(sh)
  const out = []
  for (const n of BASE_ORDER) {
    if (sh.hiddenVars.has(n)) continue
    const o = sh.shVars[n]
    if (o && !o.exported) continue
    out.push([n, o && n !== 'PWD' ? o.value ?? '' : base[n]])
  }
  for (const [n, o] of Object.entries(sh.shVars)) {
    if (BASE_ORDER.includes(n) || !o.exported || o.value === null) continue
    out.push([n, o.value])
  }
  return out
}

export function setVar(sh, name, value, exportIt) {
  sh.hiddenVars.delete(name)
  const cur = sh.shVars[name]
  const wasExported = cur ? cur.exported : BASE_ORDER.includes(name)
  sh.shVars[name] = { value, exported: exportIt ?? wasExported }
}

// leading NAME=value words of a command: the value gets ~ expanded after = and :
export const ASSIGN_RE = /^[A-Za-z_][A-Za-z0-9_]*=/
export function splitAssignment(text, home) {
  const i = text.indexOf('=')
  return { name: text.slice(0, i), value: text.slice(i + 1).replace(/(^|:)~(?=\/|:|$)/g, (m, c) => c + home) }
}

// run fn with NAME=value assignments in force for that one command only
export function withTempVars(sh, assigns, fn) {
  const saved = {}
  const hidden = new Set(sh.hiddenVars)
  for (const { name, value } of assigns) {
    if (!(name in saved)) saved[name] = sh.shVars[name]
    setVar(sh, name, value, true)
  }
  try {
    return fn()
  } finally {
    for (const [n, o] of Object.entries(saved)) {
      if (o === undefined) delete sh.shVars[n]
      else sh.shVars[n] = o
    }
    sh.hiddenVars = hidden
  }
}

const dq = (s) => s.replace(/(["\\$`])/g, '\\$1')

function exportCommand(sh, args) {
  const names = args.filter((a) => !/^-[a-zA-Z]+$/.test(a))
  const unexport = args.includes('-n')
  if (!names.length) {
    const list = exportedList(sh).map(([n, v]) => [n, v])
    for (const [n, o] of Object.entries(sh.shVars)) if (o.exported && o.value === null) list.push([n, null])
    list.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    return { out: list.map(([n, v]) => (v === null ? `declare -x ${n}` : `declare -x ${n}="${dq(v)}"`)) }
  }
  const out = []
  let failed = false
  for (const a of names) {
    const eq = a.indexOf('=')
    const name = eq >= 0 ? a.slice(0, eq) : a
    if (!NAME_RE.test(name)) {
      out.push(`bash: export: \`${a}': not a valid identifier`)
      failed = true
      continue
    }
    if (eq >= 0) {
      setVar(sh, name, splitAssignment(a, sh.home).value, !unexport)
    } else if (unexport) {
      if (sh.shVars[name]) sh.shVars[name].exported = false
      else if (BASE_ORDER.includes(name)) sh.shVars[name] = { value: baseValues(sh)[name], exported: false }
    } else if (sh.shVars[name]) {
      sh.shVars[name].exported = true
    } else if (!BASE_ORDER.includes(name) || sh.hiddenVars.has(name)) {
      sh.shVars[name] = { value: sh.hiddenVars.has(name) ? null : name === 'HOSTNAME' ? 'linux' : null, exported: true }
      sh.hiddenVars.delete(name)
    }
  }
  return { out, fail: failed }
}

function unsetCommand(sh, args) {
  const out = []
  let failed = false
  for (const a of args.filter((x) => !x.startsWith('-'))) {
    if (!NAME_RE.test(a)) {
      out.push(`bash: unset: \`${a}': not a valid identifier`)
      failed = true
      continue
    }
    delete sh.shVars[a]
    if (BASE_ORDER.includes(a) || a === 'HOSTNAME') sh.hiddenVars.add(a)
  }
  return { out, fail: failed }
}

function envCommand(sh, args, stdin) {
  const assigns = []
  let i = 0
  while (i < args.length && ASSIGN_RE.test(args[i])) assigns.push(splitAssignment(args[i++], sh.home))
  if (i < args.length && args[i].startsWith('-')) return err(`env: invalid option -- '${args[i].replace(/^-+/, '')}'`, "Try 'env --help' for more information.")
  return withTempVars(sh, assigns, () => {
    if (i < args.length) {
      const [cmd, ...rest] = args.slice(i)
      return sh.dispatch(cmd, rest, stdin) ?? err(`env: '${cmd}': No such file or directory`)
    }
    return { out: [...exportedList(sh).map(([n, v]) => `${n}=${v}`), '_=/usr/bin/env'] }
  })
}

function printenvCommand(sh, args) {
  const list = exportedList(sh)
  if (!args.length) return { out: [...list.map(([n, v]) => `${n}=${v}`), '_=/usr/bin/printenv'] }
  const out = []
  let missing = false
  for (const a of args) {
    const hit = list.find(([n]) => n === a)
    if (hit) out.push(hit[1])
    else missing = true
  }
  return { out, fail: missing }
}

/* ---------- aliases, type, command ---------- */

const quoteAlias = (v) => `'${v.replace(/'/g, "'\\''")}'`

function aliasCommand(sh, args) {
  const names = args.filter((a) => a !== '-p')
  if (!names.length) return { out: Object.keys(sh.shAliases).sort().map((n) => `alias ${n}=${quoteAlias(sh.shAliases[n])}`) }
  const out = []
  let failed = false
  for (const a of names) {
    const eq = a.indexOf('=')
    if (eq > 0) {
      const name = a.slice(0, eq)
      if (/[\s/$|&;<>]/.test(name)) {
        out.push(`bash: alias: \`${name}': invalid alias name`)
        failed = true
      } else sh.shAliases[name] = a.slice(eq + 1)
    } else if (sh.shAliases[a] !== undefined) out.push(`alias ${a}=${quoteAlias(sh.shAliases[a])}`)
    else {
      out.push(`bash: alias: ${a}: not found`)
      failed = true
    }
  }
  return { out, fail: failed }
}

function unaliasCommand(sh, args) {
  if (!args.length) return err('unalias: usage: unalias [-a] name [name ...]')
  if (args.includes('-a')) {
    sh.shAliases = {}
    return { out: [] }
  }
  const out = []
  let failed = false
  for (const a of args) {
    if (sh.shAliases[a] === undefined) {
      out.push(`bash: unalias: ${a}: not found`)
      failed = true
    } else delete sh.shAliases[a]
  }
  return { out, fail: failed }
}

export const pathDirs = (sh) => envMap(sh).PATH.split(':').filter(Boolean)

// what a name would run: an alias, a builtin, or the first program on PATH
function lookup(sh, name) {
  if (sh.shAliases[name] !== undefined && !sh.inScript) return { kind: 'alias', text: sh.shAliases[name] }
  if (SHELL_BUILTINS.has(name)) return { kind: 'builtin' }
  for (const d of pathDirs(sh)) {
    const abs = d + '/' + name
    const node = getNode(sh.fs, abs)
    if (node && node.type === 'file') return { kind: 'file', path: abs }
  }
  return null
}

function typeCommand(sh, args) {
  const out = []
  let failed = false
  for (const a of args.filter((x) => !x.startsWith('-'))) {
    const r = lookup(sh, a)
    if (!r) {
      out.push(`bash: type: ${a}: not found`)
      failed = true
    } else if (r.kind === 'alias') out.push(`${a} is aliased to \`${r.text}'`)
    else if (r.kind === 'builtin') out.push(`${a} is a shell builtin`)
    else out.push(`${a} is ${r.path}`)
  }
  return { out, fail: failed }
}

function commandCommand(sh, args, stdin) {
  if (args[0] === '-v' || args[0] === '-V') {
    const out = []
    let missing = false
    for (const a of args.slice(1)) {
      const r = lookup(sh, a)
      if (!r) missing = true
      else out.push(r.kind === 'alias' ? `alias ${a}=${quoteAlias(r.text)}` : r.kind === 'builtin' ? a : r.path)
    }
    return { out, fail: missing }
  }
  if (!args.length) return { out: [] }
  const [cmd, ...rest] = args
  return sh.dispatch(cmd, rest, stdin) ?? err(`bash: ${cmd}: command not found`)
}

/* ---------- source, exec bash, bash -c ---------- */

const linesOf = (content) => (content === '' ? [] : content.replace(/\n$/, '').split('\n'))

// run each line of text in the current shell. Comments and blank lines are skipped
function runLines(sh, content) {
  const out = []
  for (const line of linesOf(content)) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    out.push(...sh.exec(line).out)
  }
  return out
}

function sourceCommand(sh, args) {
  if (!args.length) return err('bash: source: filename argument required', 'source: usage: source filename [arguments]')
  const node = getNode(sh.fs, resolve(sh.cwd, args[0]))
  if (!node) return err(`bash: ${args[0]}: No such file or directory`)
  if (node.type === 'dir') return err(`bash: source: ${args[0]}: is a directory`)
  if (node.binary) return err(`bash: ${args[0]}: cannot execute binary file`)
  if (!canRead(node)) return err(`bash: ${args[0]}: Permission denied`)
  return { out: runLines(sh, node.content) }
}

// a child shell sees only what was exported, and nothing it changes comes back
function inChild(sh, fn) {
  const saved = { vars: sh.shVars, aliases: sh.shAliases, hidden: sh.hiddenVars, script: sh.inScript }
  const vars = {}
  for (const [n, o] of Object.entries(sh.shVars)) if (o.exported && o.value !== null) vars[n] = { value: o.value, exported: true }
  sh.shVars = vars
  sh.shAliases = {}
  sh.hiddenVars = new Set(sh.hiddenVars)
  sh.inScript = true
  try {
    return fn()
  } finally {
    sh.shVars = saved.vars
    sh.shAliases = saved.aliases
    sh.hiddenVars = saved.hidden
    sh.inScript = saved.script
  }
}

// a new shell in place, like opening a new terminal window: everything set so far is forgotten (exported
// variables too), then ~/.bashrc is read. (A real nested bash would keep what was exported: that is what
// bash -c shows. The practice shell has no second window, so this stands in for one.)
function freshShell(sh) {
  sh.shAliases = {}
  sh.shVars = {}
  sh.hiddenVars = new Set()
  const rc = getNode(sh.fs, sh.home + '/.bashrc')
  if (rc && rc.type === 'file' && canRead(rc)) return { out: runLines(sh, rc.content) }
  return { out: [] }
}

function bashCommand(sh, args) {
  if (args.includes('--version')) return { out: ['GNU bash, version 5.2.21(1)-release (x86_64-pc-linux-gnu)'] }
  const ci = args.indexOf('-c')
  if (ci >= 0) {
    if (args[ci + 1] === undefined) return err('bash: -c: option requires an argument')
    const text = args[ci + 1]
    return inChild(sh, () => ({ out: sh.exec(text).out }))
  }
  const file = args.find((a) => !a.startsWith('-'))
  if (file !== undefined) {
    const node = getNode(sh.fs, resolve(sh.cwd, file))
    if (!node) return err(`bash: ${file}: No such file or directory`)
    if (node.type === 'dir') return err(`bash: ${file}: Is a directory`)
    if (!canRead(node)) return err(`bash: ${file}: Permission denied`)
    return inChild(sh, () => ({ out: runLines(sh, node.content) }))
  }
  return freshShell(sh)
}

function execCommand(sh, args) {
  const rest = args.filter((a) => !/^-[a-z]+$/.test(a))
  if (!rest.length) return { out: [] }
  const name = rest[0].split('/').pop()
  if (name === 'bash' || name === 'sh') return freshShell(sh)
  return err(`bash: exec: ${rest[0]}: only "exec bash" is simulated here`)
}

/* ---------- tee ---------- */

function teeCommand(sh, args, stdin) {
  const append = args.includes('-a') || args.includes('--append')
  const files = args.filter((a) => !a.startsWith('-') || a === '-')
  if (stdin === null) return err('tee: nothing to read. Pipe something in, for example: echo hello | tee notes.txt')
  const lines = stdin.map((l) => (typeof l === 'string' ? l : l.map((s) => s.t).join('')))
  const body = lines.length ? lines.join('\n') + '\n' : ''
  const out = [...lines]
  let failed = false
  for (const f of files) {
    const abs = resolve(sh.cwd, f)
    const { dir, name } = splitPath(abs)
    const parent = getNode(sh.fs, dir)
    if (!parent || parent.type !== 'dir') {
      out.push(`tee: ${f}: No such file or directory`)
      failed = true
      continue
    }
    let node = getNode(sh.fs, abs)
    if (node && node.type === 'dir') {
      out.push(`tee: ${f}: Is a directory`)
      failed = true
      continue
    }
    const t = stamp(sh)
    if (!node) {
      if (!canWrite(parent)) {
        out.push(`tee: ${f}: Permission denied`)
        failed = true
        continue
      }
      node = newFile(sh.fs, '', { mtime: t })
      parent.children[name] = node
      parent.mtime = t
    } else if (!canWrite(node)) {
      out.push(`tee: ${f}: Permission denied`)
      failed = true
      continue
    }
    node.content = append ? node.content + body : body
    node.size = node.content.length
    node.mtime = t
  }
  return { out, fail: failed }
}

/* ---------- how the shell finds a command on PATH ---------- */

const STD_DIRS = ['/bin', '/usr/bin', '/usr/local/bin']

// Is a built-in command of the practice shell reachable through the current PATH?
// Programs that have a file in a standard folder must be on PATH; the few that live in a folder this
// machine does not model (useradd in /usr/sbin) are always reachable.
export function commandVisible(sh, cmd) {
  if (!STD_DIRS.some((d) => getNode(sh.fs, d + '/' + cmd, false))) return true
  return pathDirs(sh).some((d) => getNode(sh.fs, d + '/' + cmd, false)?.type === 'file')
}

// a name that is not a built-in command: a script or an installed program somewhere on PATH.
// returns { abs, node } or null
export function findOnPath(sh, cmd) {
  for (const d of pathDirs(sh)) {
    const abs = d + '/' + cmd
    const node = getNode(sh.fs, abs)
    if (node && node.type === 'file') return { abs, node }
  }
  return null
}

export function aliasText(sh, name) {
  return sh.inScript ? undefined : sh.shAliases[name]
}

export const setupCommands = {
  export: exportCommand,
  unset: unsetCommand,
  env: envCommand,
  printenv: printenvCommand,
  alias: aliasCommand,
  unalias: unaliasCommand,
  type: typeCommand,
  command: commandCommand,
  source: sourceCommand,
  '.': sourceCommand,
  exec: execCommand,
  bash: bashCommand,
  sh: bashCommand,
  tee: teeCommand,
}

/* ====================================================================== */
/* packages                                                               */
/* ====================================================================== */

// [name, version, description, installed size in kB, section]
const BASE_PACKAGES = [
  ['apt', '2.7.14build2', 'commandline package manager', 4131, 'admin'],
  ['at', '3.2.5-2.1ubuntu3', 'Delayed job execution and batch processing', 130, 'admin'],
  ['bash', '5.2.21-2ubuntu4', 'GNU Bourne Again SHell', 1865, 'shells'],
  ['ca-certificates', '20240203', 'Common CA certificates', 160, 'misc'],
  ['coreutils', '9.4-3ubuntu6', 'GNU core utilities', 7366, 'utils'],
  ['cron', '3.0pl1-184ubuntu2', 'process scheduling daemon', 226, 'admin'],
  ['dpkg', '1.22.6ubuntu6.1', 'Debian package management system', 6609, 'admin'],
  ['findutils', '4.9.0-5build1', 'utilities for finding files--find, xargs', 1659, 'utils'],
  ['gawk', '1:5.2.1-2build3', 'GNU awk, a pattern scanning and processing language', 2915, 'interpreters'],
  ['grep', '3.11-4build1', 'GNU grep, egrep and fgrep', 1000, 'utils'],
  ['gzip', '1.12-1ubuntu3', 'GNU compression utilities', 232, 'utils'],
  ['less', '590-2ubuntu2', 'pager program similar to more', 391, 'text'],
  ['libc6', '2.39-0ubuntu8.3', 'GNU C Library: Shared libraries', 13182, 'libs'],
  ['man-db', '2.12.0-4build2', 'tools for reading manual pages', 2263, 'doc'],
  ['nano', '7.2-2build1', 'small, friendly text editor inspired by Pico', 2308, 'editors'],
  ['nginx', '1.24.0-2ubuntu7.1', 'small, powerful, scalable web/proxy server', 1536, 'httpd'],
  ['openssh-server', '1:9.6p1-3ubuntu13.5', 'secure shell (SSH) server, for secure access from remote machines', 1980, 'net'],
  ['openssl', '3.0.13-0ubuntu3.4', 'Secure Sockets Layer toolkit - cryptographic utility', 1451, 'utils'],
  ['procps', '2:4.0.4-4ubuntu3', 'programs for monitoring and managing processes', 2211, 'admin'],
  ['sed', '4.9-2build1', 'GNU stream editor for filtering/transforming text', 329, 'utils'],
  ['sudo', '1.9.15p5-3ubuntu5', 'Provide limited super user privileges to specific users', 3120, 'admin'],
  ['systemd', '255.4-1ubuntu8.4', 'system and service manager', 15110, 'admin'],
  ['tar', '1.35+dfsg-3build1', 'GNU version of the tar archiving utility', 2831, 'utils'],
  ['tree', '2.1.1-2ubuntu3', 'displays directory tree, in color', 114, 'utils'],
  ['tzdata', '2024a-3ubuntu1', 'time zone and daylight-saving time data', 3300, 'libs'],
  ['unzip', '6.0-28ubuntu4', 'De-archiver for .zip files', 380, 'utils'],
  ['util-linux', '2.39.3-9ubuntu6', 'miscellaneous system utilities', 3586, 'utils'],
  ['vim', '2:9.1.0016-1ubuntu7.3', 'Vi IMproved - enhanced vi editor', 3586, 'editors'],
  ['zip', '3.0-13ubuntu0.1', 'Archiver for .zip files', 600, 'utils'],
]

// newer versions that `apt update` finds (the catalog knows them; the machine only learns of them after update)
const UPGRADES = {
  openssl: { ver: '3.0.13-0ubuntu3.5', dl: 1000, delta: 4, repo: 'noble-updates/main' },
  tzdata: { ver: '2024b-0ubuntu0.24.04.1', dl: 276, delta: 0, repo: 'noble-updates/main' },
  vim: { ver: '2:9.1.0016-1ubuntu7.5', dl: 1552, delta: 12, repo: 'noble-updates/main' },
}

// packages that can be installed. dl and inst are in kB
const EXTRA = {
  htop: {
    ver: '3.3.0-4build1', repo: 'noble/main', sec: 'utils', dl: 128, inst: 438, files: 20, deps: [], bins: ['htop'],
    desc: 'interactive processes viewer',
    long: ['Htop is an ncursed-based process viewer similar to top, but it', 'allows one to scroll the list vertically and horizontally to see', 'all processes and their full command lines.'],
    home: 'https://htop.dev/', version: 'htop 3.3.0', triggers: ['man-db'],
  },
  jq: {
    ver: '1.7.1-3build1', repo: 'noble/main', sec: 'utils', dl: 65, inst: 108, files: 19, deps: ['libjq1', 'libonig5'], bins: ['jq'],
    desc: 'lightweight and flexible command-line JSON processor',
    long: ['jq is like sed for JSON data. You can use it to slice and filter and', 'map and transform structured data with the same ease that sed, awk,', 'grep and friends let you play with text.'],
    home: 'https://jqlang.github.io/jq/', version: 'jq-1.7.1', triggers: ['man-db'],
  },
  libjq1: {
    ver: '1.7.1-3build1', repo: 'noble/main', sec: 'libs', dl: 133, inst: 336, files: 5, deps: [], bins: [],
    desc: 'lightweight and flexible command-line JSON processor - shared library', long: ['This package contains the shared library used by jq.'], home: 'https://jqlang.github.io/jq/', triggers: ['libc-bin'],
  },
  libonig5: {
    ver: '6.9.9-1build1', repo: 'noble/main', sec: 'libs', dl: 188, inst: 600, files: 6, deps: [], bins: [],
    desc: 'regular expressions library', long: ['Oniguruma is a regular expressions library that supports a variety of character encodings.'], home: 'https://github.com/kkos/oniguruma', triggers: ['libc-bin'],
  },
  ncdu: {
    ver: '1.19-0.1', repo: 'noble/universe', sec: 'utils', dl: 51, inst: 117, files: 8, deps: [], bins: ['ncdu'],
    desc: 'ncurses disk usage viewer',
    long: ['ncdu (NCurses Disk Usage) is a curses-based version of the well-known du.', 'It provides a fast way to see what directories are using your disk space.'],
    home: 'https://dev.yorhel.nl/ncdu', version: 'ncdu 1.19', triggers: ['man-db'],
  },
}

// the whole catalog by name: installed ones as the base list, then what can be added
const CATALOG = {}
for (const [name, ver, desc, inst, sec] of BASE_PACKAGES) CATALOG[name] = { name, ver, desc, inst, sec, dl: Math.max(20, Math.round(inst / 4)), files: 12, deps: [], bins: [], repo: 'noble/main', long: [desc], triggers: [], ...(UPGRADES[name] ? { upg: UPGRADES[name] } : {}) }
for (const [name, rec] of Object.entries(EXTRA)) CATALOG[name] = { name, ...rec }

const ESSENTIAL = new Set(['bash', 'coreutils', 'libc6', 'apt', 'dpkg', 'util-linux', 'systemd', 'findutils', 'grep', 'sed', 'tar', 'gzip'])
const LOCK_ERRORS = ['E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)', 'E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?']
const READING = ['Reading package lists... Done', 'Building dependency tree... Done', 'Reading state information... Done']

const kb = (n) => `${Math.abs(n).toLocaleString('en-US')} kB`
const archName = (n) => (n.startsWith('lib') ? n + ':amd64' : n)
const debFile = (rec, ver) => `${rec.name}_${ver.replace(/^\d+:/, '')}_amd64.deb`
const isUpgradable = (sh, name) => sh.pkg.updated && sh.pkg.installed[name] && CATALOG[name]?.upg && sh.pkg.installed[name].ver !== CATALOG[name].upg.ver
const upgradables = (sh) => Object.keys(sh.pkg.installed).filter((n) => isUpgradable(sh, n)).sort()
const filesInstalled = (sh) => PACKAGE_FILES_BASE + Object.keys(sh.pkg.installed).reduce((s, n) => s + (EXTRA[n]?.files ?? 0), 0)

// the packages an auto-installed dependency list still needs: everything reachable from a manual package
function neededSet(sh, skip = new Set()) {
  const needed = new Set()
  const visit = (n) => {
    if (needed.has(n) || skip.has(n) || !sh.pkg.installed[n]) return
    needed.add(n)
    for (const d of CATALOG[n]?.deps ?? []) visit(d)
  }
  for (const [n, o] of Object.entries(sh.pkg.installed)) if (!o.auto) visit(n)
  return needed
}
const unusedAuto = (sh, skip) => {
  const needed = neededSet(sh, skip)
  return Object.keys(sh.pkg.installed).filter((n) => sh.pkg.installed[n].auto && !needed.has(n) && !skip?.has(n)).sort()
}

// short lists wrap at 79 columns with a two-space indent
function wrapNames(names) {
  const lines = []
  let cur = ' '
  for (const n of names) {
    if (cur.length + n.length + 1 > 78 && cur.trim()) {
      lines.push(cur)
      cur = ' '
    }
    cur += ' ' + n
  }
  lines.push(cur)
  return lines
}

function addBinaries(sh, rec) {
  const bindir = getNode(sh.fs, '/usr/bin')
  for (const b of rec.bins) {
    if (bindir.children[b]) continue
    bindir.children[b] = newFile(sh.fs, '', { owner: 'root', group: 'root', mode: 'rwxr-xr-x', binary: true, size: 40000 + rec.inst * 100, mtime: stamp(sh) })
  }
}
function removeBinaries(sh, rec) {
  const bindir = getNode(sh.fs, '/usr/bin')
  for (const b of rec.bins) delete bindir.children[b]
}

// an installed program has no screen here: it answers --version and says what it would do
export function packageBinary(sh, name, args) {
  const rec = Object.values(CATALOG).find((r) => r.bins.includes(name) && sh.pkg.installed[r.name])
  if (!rec) return null
  if (args.includes('--version') || args.includes('-V')) return { out: [rec.version] }
  return { out: [`(practice shell: ${name} is installed and found on PATH, but its program is not simulated. Try ${name} --version)`] }
}

/* ---------- apt ---------- */

const APT_USAGE = [
  'apt 2.7.14build2 (amd64)',
  'Usage: apt [options] command',
  '',
  'Most used commands:',
  '  list - list packages based on package names',
  '  search - search in package descriptions',
  '  show - show package details',
  '  update - update list of available packages',
  '  install - install packages',
  '  remove - remove packages',
  '  autoremove - automatically remove all unused packages',
  '  upgrade - upgrade the system by installing/upgrading packages',
  '',
  'See apt(8) for more information about the available commands.',
]

const globSource = (p) => p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
// search matches anywhere in the text; list and dpkg match the whole name, with * as a wildcard
function aptSearchPattern(p) {
  return new RegExp(globSource(p), 'i')
}
const nameGlob = (p) => new RegExp('^' + globSource(p) + '$', 'i')

function aptCommand(sh, rawArgs, isGet = false) {
  const flags = new Set()
  const rest = []
  for (const a of rawArgs) {
    if (a === '-y' || a === '--yes' || a === '--assume-yes') flags.add('y')
    else if (a === '--installed') flags.add('installed')
    else if (a === '--upgradable') flags.add('upgradable')
    else if (a === '-q' || a === '-qq' || a === '--quiet' || a === '-V' || a === '--no-install-recommends' || a === '--purge' || a === '-s') continue
    else if (a === '--version') return { out: ['apt 2.7.14build2 (amd64)'] }
    else if (a.startsWith('--')) return err(`E: Command line option ${a} is not understood in combination with the other options.`)
    else if (a.startsWith('-') && a.length > 1) {
      const ch = a.replace(/^-+/, '')[0]
      return err(`E: Command line option '${ch}' [from ${a}] is not understood in combination with the other options.`)
    } else rest.push(a)
  }
  const [verb, ...names] = rest
  if (!verb) return { out: isGet ? ["apt 2.7.14build2 (amd64)", 'Usage: apt-get [options] command', '', 'Most used commands:', '  update - Retrieve new lists of packages', '  upgrade - Perform an upgrade', '  install - Install new packages (pkg is libc6 not libc6.deb)', '  remove - Remove packages', '  purge - Remove packages and config files', '  autoremove - Remove automatically all unused packages', '', 'See the apt-get(8) manual page for more information and options.'] : APT_USAGE }
  const front = isGet ? ['update', 'upgrade', 'install', 'remove', 'purge', 'autoremove', 'dist-upgrade'] : ['update', 'upgrade', 'full-upgrade', 'install', 'remove', 'purge', 'autoremove', 'search', 'show', 'list']
  if (!front.includes(verb)) return err(`E: Invalid operation ${verb}`)

  if (verb === 'search') return aptSearch(sh, names)
  if (verb === 'show') return aptShow(sh, names)
  if (verb === 'list') return aptList(sh, names, flags)

  if (!isRoot()) {
    if (verb === 'update') return err('Reading package lists... Done', 'E: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)', 'E: Unable to lock directory /var/lib/apt/lists/', 'W: Problem unlinking the file /var/cache/apt/pkgcache.bin - RemoveCaches (13: Permission denied)', 'W: Problem unlinking the file /var/cache/apt/srcpkgcache.bin - RemoveCaches (13: Permission denied)')
    return err(...LOCK_ERRORS)
  }
  if (verb === 'update') return aptUpdate(sh)
  if (verb === 'upgrade' || verb === 'full-upgrade' || verb === 'dist-upgrade') return aptUpgrade(sh, flags)
  if (verb === 'autoremove') return aptAutoremove(sh, flags)
  if (verb === 'install') return aptInstall(sh, names, flags)
  return aptRemove(sh, names, flags, verb === 'purge')
}

function aptUpdate(sh) {
  sh.pkg.updated = true
  const n = upgradables(sh).length
  return {
    out: [
      'Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease',
      'Get:2 http://archive.ubuntu.com/ubuntu noble-updates InRelease [126 kB]',
      'Get:3 http://security.ubuntu.com/ubuntu noble-security InRelease [126 kB]',
      'Fetched 252 kB in 1s (312 kB/s)',
      'Reading package lists... Done',
      'Building dependency tree... Done',
      'Reading state information... Done',
      n ? `${n} package${n > 1 ? 's' : ''} can be upgraded. Run 'apt list --upgradable' to see ${n > 1 ? 'them' : 'it'}.` : 'All packages are up to date.',
    ],
  }
}

function aptSearch(sh, terms) {
  if (!terms.length) return err('E: You must give at least one search pattern')
  const res = terms.map(aptSearchPattern)
  const out = ['Sorting... Done', 'Full Text Search... Done']
  for (const rec of Object.values(CATALOG).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (!res.every((re) => re.test(rec.name) || re.test(rec.desc))) continue
    const inst = sh.pkg.installed[rec.name]
    out.push(`${rec.name}/noble${inst ? ',now' : ''} ${rec.ver} amd64${inst ? (inst.auto ? ' [installed,automatic]' : ' [installed]') : ''}`, `  ${rec.desc}`, '')
  }
  return { out }
}

function aptShow(sh, names) {
  if (!names.length) return err('E: No packages found')
  const out = []
  let failed = false
  for (const n of names) {
    const rec = CATALOG[n]
    if (!rec) {
      out.push(`N: Unable to locate package ${n}`, 'E: No packages found')
      failed = true
      continue
    }
    if (out.length) out.push('')
    out.push(
      `Package: ${rec.name}`,
      `Version: ${rec.ver}`,
      'Priority: optional',
      `Section: ${rec.sec}`,
      'Origin: Ubuntu',
      'Maintainer: Ubuntu Developers <ubuntu-devel-discuss@lists.ubuntu.com>',
      `Installed-Size: ${kb(rec.inst)}`,
      ...(rec.deps.length ? [`Depends: ${rec.deps.join(', ')}`] : []),
      ...(rec.home ? [`Homepage: ${rec.home}`] : []),
      `Download-Size: ${kb(rec.dl)}`,
      `APT-Sources: http://archive.ubuntu.com/ubuntu ${rec.repo} amd64 Packages`,
      `Description: ${rec.desc}`,
      ...rec.long.map((l) => ' ' + l),
      ''
    )
  }
  return { out, fail: failed }
}

function aptList(sh, patterns, flags) {
  const res = patterns.map(nameGlob)
  const out = ['Listing... Done']
  const names = Object.keys(CATALOG).sort()
  for (const n of names) {
    if (res.length && !res.some((re) => re.test(n))) continue
    const rec = CATALOG[n]
    const inst = sh.pkg.installed[n]
    if (flags.has('upgradable')) {
      if (isUpgradable(sh, n)) out.push(`${n}/${rec.upg.repo.split('/')[0]},noble-security ${rec.upg.ver} amd64 [upgradable from: ${inst.ver}]`)
      continue
    }
    if (flags.has('installed') && !inst) continue
    if (inst) {
      const tag = [inst.auto ? 'installed,automatic' : 'installed']
      const up = isUpgradable(sh, n) ? `,upgradable to: ${rec.upg.ver}` : ''
      out.push(`${n}/noble,now ${inst.ver} amd64 [${tag[0]}${up}]`)
    } else out.push(`${n}/noble ${rec.ver} amd64`)
  }
  return { out }
}

// what a transaction prints before and after the download. t = { up: [], add: [], extra: [], rem: [], purge: bool }
function sizeLine(delta) {
  return delta >= 0 ? `After this operation, ${kb(delta)} of additional disk space will be used.` : `After this operation, ${kb(delta)} disk space will be freed.`
}

function aptTransaction(sh, t, flags, notUpgraded, header) {
  const out = [...header]
  const newNames = [...t.extra, ...t.add]
  if (t.extra.length) out.push('The following additional packages will be installed:', ...wrapNames([...t.extra].sort()))
  if (newNames.length) out.push('The following NEW packages will be installed:', ...wrapNames([...newNames].sort()))
  if (t.up.length) out.push('The following packages will be upgraded:', ...wrapNames([...t.up].sort()))
  if (t.rem.length) out.push('The following packages will be REMOVED:', ...wrapNames(t.rem.map((n) => (t.purge ? n + '*' : n)).sort()))
  out.push(`${t.up.length} upgraded, ${newNames.length} newly installed, ${t.rem.length} to remove and ${notUpgraded} not upgraded.`)
  const dl = newNames.reduce((s, n) => s + CATALOG[n].dl, 0) + t.up.reduce((s, n) => s + CATALOG[n].upg.dl, 0)
  const delta =
    newNames.reduce((s, n) => s + CATALOG[n].inst, 0) + t.up.reduce((s, n) => s + CATALOG[n].upg.delta, 0) - t.rem.reduce((s, n) => s + CATALOG[n].inst, 0)
  if (dl) out.push(`Need to get ${kb(dl)} of archives.`)
  out.push(sizeLine(delta))
  if (!flags.has('y')) out.push('Do you want to continue? [Y/n] Y')
  return { out, dl }
}

function aptInstall(sh, names, flags) {
  const out = [...READING]
  const t = { up: [], add: [], extra: [], rem: [], purge: false }
  const same = []
  for (const n of names) {
    const rec = CATALOG[n]
    if (!rec) return err(...READING, `E: Unable to locate package ${n}`)
    const inst = sh.pkg.installed[n]
    if (inst) {
      if (isUpgradable(sh, n) && !t.up.includes(n)) t.up.push(n)
      else if (!isUpgradable(sh, n)) same.push(`${n} is already the newest version (${inst.ver}).`)
      if (inst.auto && !isUpgradable(sh, n)) inst.auto = false // asking for it by name makes it a manual install
      continue
    }
    const want = (name, top) => {
      if (sh.pkg.installed[name] || t.add.includes(name) || t.extra.includes(name)) return
      for (const d of CATALOG[name].deps) want(d, false)
      ;(top ? t.add : t.extra).push(name)
    }
    want(n, true)
  }
  out.push(...same)
  const notUpg = upgradables(sh).filter((n) => !t.up.includes(n)).length
  if (!t.add.length && !t.extra.length && !t.up.length) {
    out.push(`0 upgraded, 0 newly installed, 0 to remove and ${notUpg} not upgraded.`)
    return { out }
  }
  const { out: plan, dl } = aptTransaction(sh, t, flags, notUpg, [])
  out.push(...plan)

  const order = [...t.extra, ...t.add]
  let i = 1
  for (const n of order) {
    const r = CATALOG[n]
    out.push(`Get:${i++} http://archive.ubuntu.com/ubuntu ${r.repo} amd64 ${n} amd64 ${r.ver} [${kb(r.dl).replace(' kB', ' kB')}]`)
  }
  for (const n of t.up) out.push(`Get:${i++} http://archive.ubuntu.com/ubuntu ${CATALOG[n].upg.repo} amd64 ${n} amd64 ${CATALOG[n].upg.ver} [${kb(CATALOG[n].upg.dl)}]`)
  out.push(`Fetched ${kb(dl)} in 0s (${(dl * 4).toLocaleString('en-US')} kB/s)`)

  let first = true
  const database = () => {
    if (!first) return
    first = false
    out.push(`(Reading database ... ${filesInstalled(sh)} files and directories currently installed.)`)
  }
  for (const n of order) {
    const r = CATALOG[n]
    out.push(`Selecting previously unselected package ${archName(n)}.`)
    database()
    out.push(`Preparing to unpack .../${debFile(r, r.ver)} ...`, `Unpacking ${archName(n)} (${r.ver}) ...`)
  }
  for (const n of t.up) {
    const r = CATALOG[n]
    database()
    out.push(`Preparing to unpack .../${debFile(r, r.upg.ver)} ...`, `Unpacking ${n} (${r.upg.ver}) over (${sh.pkg.installed[n].ver}) ...`)
  }
  const triggers = new Set()
  for (const n of order) {
    const r = CATALOG[n]
    out.push(`Setting up ${archName(n)} (${r.ver}) ...`)
    r.triggers.forEach((x) => triggers.add(x))
  }
  for (const n of t.up) out.push(`Setting up ${n} (${CATALOG[n].upg.ver}) ...`)
  if (t.up.length) triggers.add('man-db')
  for (const x of ['man-db', 'libc-bin']) {
    if (triggers.has(x)) out.push(`Processing triggers for ${x} (${x === 'man-db' ? '2.12.0-4build2' : '2.39-0ubuntu8.3'}) ...`)
  }

  // the machine changes only now
  for (const n of order) {
    sh.pkg.installed[n] = { ver: CATALOG[n].ver, auto: t.extra.includes(n) }
    addBinaries(sh, CATALOG[n])
  }
  for (const n of t.up) sh.pkg.installed[n].ver = CATALOG[n].upg.ver
  return { out }
}

function aptUpgrade(sh, flags) {
  const up = upgradables(sh)
  const out = [...READING, 'Calculating upgrade... Done']
  if (!up.length) return { out: [...out, '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.'] }
  const { out: plan, dl } = aptTransaction(sh, { up, add: [], extra: [], rem: [], purge: false }, flags, 0, [])
  out.push(...plan)
  up.forEach((n, i) => out.push(`Get:${i + 1} http://archive.ubuntu.com/ubuntu ${CATALOG[n].upg.repo} amd64 ${n} amd64 ${CATALOG[n].upg.ver} [${kb(CATALOG[n].upg.dl)}]`))
  out.push(`Fetched ${kb(dl)} in 0s (${(dl * 4).toLocaleString('en-US')} kB/s)`, `(Reading database ... ${filesInstalled(sh)} files and directories currently installed.)`)
  for (const n of up) out.push(`Preparing to unpack .../${debFile(CATALOG[n], CATALOG[n].upg.ver)} ...`, `Unpacking ${n} (${CATALOG[n].upg.ver}) over (${sh.pkg.installed[n].ver}) ...`)
  for (const n of up) out.push(`Setting up ${n} (${CATALOG[n].upg.ver}) ...`)
  out.push('Processing triggers for man-db (2.12.0-4build2) ...')
  for (const n of up) sh.pkg.installed[n].ver = CATALOG[n].upg.ver
  return { out }
}

function removalOutput(sh, rem, flags, purge, hint) {
  const out = [...READING]
  if (hint.length) out.push('The following packages were automatically installed and are no longer required:', ...wrapNames(hint), "Use 'sudo apt autoremove' to remove them.")
  const notUpg = upgradables(sh).length
  const { out: plan } = aptTransaction(sh, { up: [], add: [], extra: [], rem, purge }, flags, notUpg, [])
  out.push(...plan)
  out.push(`(Reading database ... ${filesInstalled(sh)} files and directories currently installed.)`)
  const triggers = new Set()
  for (const n of rem) {
    out.push(`Removing ${archName(n)} (${sh.pkg.installed[n].ver}) ...`)
    if (purge) out.push(`Purging configuration files for ${archName(n)} (${sh.pkg.installed[n].ver}) ...`)
    CATALOG[n].triggers.forEach((x) => triggers.add(x))
  }
  for (const x of ['man-db', 'libc-bin']) if (triggers.has(x)) out.push(`Processing triggers for ${x} (${x === 'man-db' ? '2.12.0-4build2' : '2.39-0ubuntu8.3'}) ...`)
  for (const n of rem) {
    removeBinaries(sh, CATALOG[n])
    delete sh.pkg.installed[n]
  }
  return { out }
}

function aptRemove(sh, names, flags, purge) {
  if (!names.length) return { out: [...READING, `0 upgraded, 0 newly installed, 0 to remove and ${upgradables(sh).length} not upgraded.`] }
  const out = [...READING]
  const rem = []
  for (const n of names) {
    if (!CATALOG[n]) return err(...READING, `E: Unable to locate package ${n}`)
    if (!sh.pkg.installed[n]) out.push(`Package '${n}' is not installed, so not removed`)
    else if (ESSENTIAL.has(n)) return err(...READING, 'E: Removing essential system-critical packages is not permitted. This might break the system.')
    else if (!rem.includes(n)) rem.push(n)
  }
  if (!rem.length) return { out: [...out, `0 upgraded, 0 newly installed, 0 to remove and ${upgradables(sh).length} not upgraded.`] }
  // dependencies nothing else needs once these are gone
  const before = new Set(unusedAuto(sh))
  const hint = unusedAuto(sh, new Set(rem)).filter((n) => !before.has(n) && !rem.includes(n))
  const res = removalOutput(sh, rem, flags, purge, hint)
  return { out: [...out.filter((l) => l.startsWith('Package')), ...res.out] }
}

function aptAutoremove(sh, flags) {
  const rem = unusedAuto(sh)
  if (!rem.length) return { out: [...READING, `0 upgraded, 0 newly installed, 0 to remove and ${upgradables(sh).length} not upgraded.`] }
  return removalOutput(sh, rem, flags, false, [])
}

/* ---------- dpkg ---------- */

function dpkgCommand(sh, args) {
  const op = args.find((a) => a.startsWith('-'))
  const rest = args.filter((a) => !a.startsWith('-'))
  if (!op) return err('dpkg: error: need an action option', '', 'Type dpkg --help for help about installing and deinstalling packages [*];')
  if (op === '-i' || op === '-r' || op === '-P' || op === '--install' || op === '--remove' || op === '--purge') {
    if (!isRoot()) return err('dpkg: error: requested operation requires superuser privilege')
    return err(`dpkg: error: cannot access archive '${rest[0] ?? ''}': No such file or directory`)
  }
  if (op === '-l' || op === '--list') {
    const res = rest.map(nameGlob)
    const rows = Object.entries(sh.pkg.installed)
      .filter(([n]) => !res.length || rest.some((p, i) => (p.includes('*') ? res[i].test(n) : p === n)))
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([n, o]) => [n, o.ver, CATALOG[n].desc])
    if (rest.length && !rows.length) return err(`dpkg-query: no packages found matching ${rest[0]}`)
    const wn = Math.max(4, ...rows.map((r) => r[0].length))
    const wv = Math.max(7, ...rows.map((r) => r[1].length))
    return {
      out: [
        'Desired=Unknown/Install/Remove/Purge/Hold',
        '| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend',
        '|/ Err?=(none)/Reinst-required (Status,Err: uppercase=bad)',
        `||/ ${'Name'.padEnd(wn)} ${'Version'.padEnd(wv)} ${'Architecture'} Description`,
        `+++-${'='.repeat(wn)}-${'='.repeat(wv)}-${'='.repeat(12)}-${'='.repeat(40)}`,
        ...rows.map(([n, v, d]) => `ii  ${n.padEnd(wn)} ${v.padEnd(wv)} amd64        ${d}`),
      ],
    }
  }
  if (op === '-s' || op === '--status') {
    if (!rest.length) return err('dpkg-query: error: --status needs a valid package name but \'\' is not: empty string')
    const n = rest[0]
    const o = sh.pkg.installed[n]
    if (!o) return err(`dpkg-query: package '${n}' is not installed and no information is available`, 'Use dpkg --info (= dpkg-deb --info) to examine archive files.')
    const r = CATALOG[n]
    return {
      out: [
        `Package: ${n}`,
        'Status: install ok installed',
        'Priority: optional',
        `Section: ${r.sec}`,
        `Installed-Size: ${r.inst}`,
        'Maintainer: Ubuntu Developers <ubuntu-devel-discuss@lists.ubuntu.com>',
        'Architecture: amd64',
        `Version: ${o.ver}`,
        ...(r.deps.length ? [`Depends: ${r.deps.join(', ')}`] : []),
        `Description: ${r.desc}`,
        ...(r.home ? [`Homepage: ${r.home}`] : []),
      ],
    }
  }
  return err(`dpkg: error: unknown option ${op}`, '', 'Type dpkg --help for help about installing and deinstalling packages [*];')
}

/* ---------- dnf (a Fedora-style view over the same package list) ---------- */

const RPM_NAMES = { cron: 'cronie', vim: 'vim-enhanced', libc6: 'glibc', libonig5: 'oniguruma', libjq1: 'jq-libs', 'openssh-server': 'openssh-server', 'util-linux': 'util-linux-core', tzdata: 'tzdata' }
const rpmName = (n) => RPM_NAMES[n] ?? n
// the version the Fedora side shows: the upstream version plus a release. An update gets release 2
const rpmVer = (rec, ver) => ver.replace(/^\d+:/, '').replace(/[-+~].*$/, '') + (rec.upg && rec.upg.ver === ver ? '-2.fc40' : '-1.fc40')
const rpmFull = (n, ver, rec) => `${rpmName(n)}-${rpmVer(rec, ver)}.x86_64`
const DNF_BY_NAME = Object.fromEntries(Object.keys(CATALOG).map((n) => [rpmName(n), n]))
const DNF_ROOT = ['Error: This command has to be run with superuser privileges (under the root user on most systems).']
const DNF_META = 'Last metadata expiration check: 0:12:04 ago on Mon 14 Dec 2026 09:18:52 AM UTC.'
const dnfUpgradables = (sh) => Object.keys(sh.pkg.installed).filter((n) => CATALOG[n]?.upg && sh.pkg.installed[n].ver !== CATALOG[n].upg.ver).sort()
const DEB_ONLY = new Set(['apt', 'dpkg'])
const kib = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)} M` : `${n} k`)

// sections: [[title, rows]...], each row [name, arch, version, repo, size]; one set of column widths for all
function dnfTable(sections) {
  const all = sections.flatMap((x) => x[1])
  const w = [Math.max(7, ...all.map((r) => r[0].length)) + 2, 14, Math.max(7, ...all.map((r) => r[2].length)) + 2, 12]
  const last = Math.max(5, 80 - 1 - w[0] - w[1] - w[2] - w[3])
  const line = '='.repeat(80)
  const fmt = (r) => ' ' + r[0].padEnd(w[0]) + r[1].padEnd(w[1]) + r[2].padEnd(w[2]) + r[3].padEnd(w[3]) + r[4].padStart(last)
  return [line, fmt(['Package', 'Architecture', 'Version', 'Repository', 'Size']), line, ...sections.flatMap(([title, rows]) => [title, ...rows.map(fmt)])]
}

function dnfCommand(sh, rawArgs) {
  const flags = new Set()
  const rest = []
  for (const a of rawArgs) {
    if (a === '-y' || a === '--assumeyes') flags.add('y')
    else if (a === '--version') return { out: ['4.20.0', '  Installed: dnf-0:4.20.0-1.fc40.noarch'] }
    else if (a.startsWith('-') && a.length > 1) continue
    else rest.push(a)
  }
  const [verb, ...names] = rest
  if (!verb) return err('usage: dnf [options] COMMAND', '', 'List of Main Commands:', '', 'check-update   Check for available package upgrades', 'info           Display details about a package or group of packages', 'install        Install a package on the system', 'list           List available packages', 'remove         Remove a package or packages from the system', 'search         Search package details for the given string', 'upgrade        Upgrade a package or packages on your system')
  const known = ['install', 'remove', 'erase', 'search', 'info', 'list', 'check-update', 'upgrade', 'update']
  if (!known.includes(verb)) return err(`No such command: ${verb}. Please use /usr/bin/dnf --help`, 'It could be a DNF plugin command, try: "dnf install \'dnf-command(' + verb + ')\'"')
  const recOf = (rn) => (DNF_BY_NAME[rn] ? CATALOG[DNF_BY_NAME[rn]] : null)

  if (verb === 'search') {
    if (!names.length) return err('Error: search: ...')
    const res = names.map(aptSearchPattern)
    const hits = Object.values(CATALOG).filter((r) => res.some((re) => re.test(rpmName(r.name)) || re.test(r.desc))).sort((a, b) => (rpmName(a.name) < rpmName(b.name) ? -1 : 1))
    if (!hits.length) return err(DNF_META, `No matches found.`)
    return { out: [DNF_META, `${'='.repeat(20)} Name & Summary Matched: ${names.join(', ')} ${'='.repeat(20)}`.slice(0, 80), ...hits.map((r) => `${rpmName(r.name)}.x86_64 : ${r.desc}`)] }
  }
  if (verb === 'info') {
    const r = recOf(names[0])
    if (!names.length || !r) return err(DNF_META, 'Error: No matching Packages to list')
    const inst = sh.pkg.installed[r.name]
    return {
      out: [
        DNF_META,
        inst ? 'Installed Packages' : 'Available Packages',
        `Name         : ${rpmName(r.name)}`,
        `Version      : ${rpmVer(r, r.ver).replace(/-1\.fc40$/, '')}`,
        'Release      : 1.fc40',
        'Architecture : x86_64',
        `Size         : ${kib(r.inst)}`,
        `Source       : ${rpmName(r.name)}-${rpmVer(r, r.ver).replace(/-1\.fc40$/, '')}-1.fc40.src.rpm`,
        `Repository   : ${inst ? '@System' : 'fedora'}`,
        `Summary      : ${r.desc}`,
        `URL          : ${r.home ?? 'https://fedoraproject.org'}`,
        'License      : GPL-2.0-or-later',
        `Description  : ${r.long[0]}`,
      ],
    }
  }
  if (verb === 'list') {
    const kinds = ['installed', 'available', 'updates', 'all']
    const kind = kinds.includes(names[0]) ? names[0] : 'all'
    const pats = (kinds.includes(names[0]) ? names.slice(1) : names).map(nameGlob)
    const wanted = (n) => !DEB_ONLY.has(n) && (!pats.length || pats.some((re) => re.test(rpmName(n)) || re.test(n)))
    const rows = []
    const addInst = () => Object.entries(sh.pkg.installed).filter(([n]) => wanted(n)).forEach(([n, o]) => rows.push([`${rpmName(n)}.x86_64`, rpmVer(CATALOG[n], o.ver), '@System']))
    const addAvail = () => Object.values(CATALOG).filter((r) => !sh.pkg.installed[r.name] && EXTRA[r.name] && wanted(r.name)).forEach((r) => rows.push([`${rpmName(r.name)}.x86_64`, rpmVer(r, r.ver), 'fedora']))
    const out = [DNF_META]
    const show = (title, list) => {
      list.sort((a, b) => (a[0] < b[0] ? -1 : 1))
      const w = Math.max(...list.map((r) => r[0].length)) + 2
      out.push(title, ...list.map((r) => r[0].padEnd(w) + r[1].padEnd(24) + r[2]))
    }
    if (kind === 'installed') {
      addInst()
      if (!rows.length) return err(DNF_META, 'Error: No matching Packages to list')
      show('Installed Packages', rows)
    } else if (kind === 'available') {
      addAvail()
      if (!rows.length) return err(DNF_META, 'Error: No matching Packages to list')
      show('Available Packages', rows)
    } else if (kind === 'updates') {
      for (const n of dnfUpgradables(sh).filter(wanted)) rows.push([`${rpmName(n)}.x86_64`, rpmVer(CATALOG[n], CATALOG[n].upg.ver), 'updates'])
      if (rows.length) show('Available Upgrades', rows)
    } else {
      addInst()
      addAvail()
      if (!rows.length) return err(DNF_META, 'Error: No matching Packages to list')
      show('Packages', rows)
    }
    return { out }
  }
  if (verb === 'check-update') {
    const up = dnfUpgradables(sh)
    if (!up.length) return { out: [DNF_META] }
    return { out: [DNF_META, '', ...up.map((n) => `${rpmName(n)}.x86_64`.padEnd(34) + rpmVer(CATALOG[n], CATALOG[n].upg.ver).padEnd(22) + 'updates')], fail: true }
  }

  // install, remove, upgrade
  if (!isRoot()) return err(...DNF_ROOT)
  if (verb === 'upgrade' || verb === 'update') {
    const up = dnfUpgradables(sh)
    if (!up.length) return { out: [DNF_META, 'Dependencies resolved.', 'Nothing to do.', 'Complete!'] }
    const rows = up.map((n) => [rpmName(n), 'x86_64', rpmVer(CATALOG[n], CATALOG[n].upg.ver), 'updates', kib(CATALOG[n].upg.dl)])
    const out = [DNF_META, 'Dependencies resolved.', ...dnfTable([['Upgrading:', rows]]), '', 'Transaction Summary', '='.repeat(80), `Upgrade  ${up.length} Package${up.length > 1 ? 's' : ''}`, '', `Total download size: ${kib(up.reduce((s, n) => s + CATALOG[n].upg.dl, 0))}`]
    if (!flags.has('y')) return err(...out, 'Is this ok [y/N]: Operation aborted.')
    for (const n of up) sh.pkg.installed[n].ver = CATALOG[n].upg.ver
    return { out: [...out, 'Is this ok [y/N]: y', 'Running transaction', ...up.map((n, i) => `  Upgrading        : ${rpmFull(n, CATALOG[n].upg.ver, CATALOG[n])}`.padEnd(70) + `${i + 1}/${up.length}`), '', 'Upgraded:', ...up.map((n) => `  ${rpmFull(n, CATALOG[n].upg.ver, CATALOG[n])}`), '', 'Complete!'] }
  }
  if (!names.length) return err('Error: Need a package name')
  const out = [DNF_META]

  if (verb === 'install') {
    const add = []
    const extra = []
    for (const rn of names) {
      const rec = recOf(rn)
      if (!rec) return err(DNF_META, `No match for argument: ${rn}`, `Error: Unable to find a match: ${rn}`)
      const inst = sh.pkg.installed[rec.name]
      if (inst) {
        out.push(`Package ${rpmFull(rec.name, inst.ver, rec)} is already installed.`)
        continue
      }
      const want = (n, top) => {
        if (sh.pkg.installed[n] || add.includes(n) || extra.includes(n)) return
        for (const d of CATALOG[n].deps) want(d, false)
        ;(top ? add : extra).push(n)
      }
      want(rec.name, true)
    }
    out.push('Dependencies resolved.')
    if (!add.length) return { out: [...out, 'Nothing to do.', 'Complete!'] }
    const all = [...add, ...extra]
    const rowOf = (n) => [rpmName(n), 'x86_64', rpmVer(CATALOG[n], CATALOG[n].ver), 'fedora', kib(CATALOG[n].dl)]
    const rows = dnfTable([['Installing:', add.map(rowOf)], ...(extra.length ? [['Installing dependencies:', extra.map(rowOf)]] : [])])
    const dl = all.reduce((s, n) => s + CATALOG[n].dl, 0)
    const inst = all.reduce((s, n) => s + CATALOG[n].inst, 0)
    out.push(...rows, '', 'Transaction Summary', '='.repeat(80), `Install  ${all.length} Package${all.length > 1 ? 's' : ''}`, '', `Total download size: ${kib(dl)}`, `Installed size: ${kib(inst)}`)
    if (!flags.has('y')) return err(...out, 'Is this ok [y/N]: Operation aborted.')
    out.push('Is this ok [y/N]: y', 'Downloading Packages:')
    for (const n of all) out.push(`${rpmFull(n, CATALOG[n].ver, CATALOG[n])}`.padEnd(50) + `2.3 MB/s | ${CATALOG[n].dl} kB     00:00`)
    out.push('-'.repeat(80), 'Total'.padEnd(50) + `1.1 MB/s | ${dl} kB     00:00`, 'Running transaction check', 'Transaction check succeeded.', 'Running transaction test', 'Transaction test succeeded.', 'Running transaction')
    all.forEach((n, i) => out.push(`  Installing       : ${rpmFull(n, CATALOG[n].ver, CATALOG[n])}`.padEnd(70) + `${i + 1}/${all.length}`))
    out.push('', 'Installed:', ...all.map((n) => `  ${rpmFull(n, CATALOG[n].ver, CATALOG[n])}`), '', 'Complete!')
    for (const n of all) {
      sh.pkg.installed[n] = { ver: CATALOG[n].ver, auto: extra.includes(n) }
      addBinaries(sh, CATALOG[n])
    }
    return { out }
  }

  // remove / erase
  const rem = []
  for (const rn of names) {
    const rec = recOf(rn)
    if (!rec || !sh.pkg.installed[rec.name]) return err(DNF_META, `No match for argument: ${rn}`, 'No packages marked for removal.')
    if (ESSENTIAL.has(rec.name)) return err(DNF_META, `Error: The operation would result in removing the following protected packages: ${rpmName(rec.name)}`)
    if (!rem.includes(rec.name)) rem.push(rec.name)
  }
  const rows = rem.map((n) => [rpmName(n), 'x86_64', rpmVer(CATALOG[n], sh.pkg.installed[n].ver), '@System', kib(CATALOG[n].inst)])
  out.push('Dependencies resolved.', ...dnfTable([['Removing:', rows]]), '', 'Transaction Summary', '='.repeat(80), `Remove  ${rem.length} Package${rem.length > 1 ? 's' : ''}`, '', `Freed space: ${kib(rem.reduce((s, n) => s + CATALOG[n].inst, 0))}`)
  if (!flags.has('y')) return err(...out, 'Is this ok [y/N]: Operation aborted.')
  out.push('Is this ok [y/N]: y', 'Running transaction')
  rem.forEach((n, i) => out.push(`  Erasing          : ${rpmFull(n, sh.pkg.installed[n].ver, CATALOG[n])}`.padEnd(70) + `${i + 1}/${rem.length}`))
  out.push('', 'Removed:', ...rem.map((n) => `  ${rpmFull(n, sh.pkg.installed[n].ver, CATALOG[n])}`), '', 'Complete!')
  for (const n of rem) {
    removeBinaries(sh, CATALOG[n])
    delete sh.pkg.installed[n]
  }
  return { out }
}

/* ====================================================================== */
/* disks                                                                  */
/* ====================================================================== */

// the block devices of this machine. sda holds the system, sdb is a spare disk with one partition
const DEVICES = [
  { name: 'sda', maj: 8, min: 0, size: '31G', type: 'disk' },
  { name: 'sda1', parent: 'sda', maj: 8, min: 1, size: '512M', type: 'part', fstype: 'vfat', fsver: 'FAT32', label: '', uuid: '3A2B-91C4' },
  { name: 'sda2', parent: 'sda', maj: 8, min: 2, size: '30.5G', type: 'part', fstype: 'ext4', fsver: '1.0', label: '', uuid: 'c1b7e1f0-5d3a-4b1e-9a7e-2f6d8c4b0a11' },
  { name: 'sdb', maj: 8, min: 16, size: '10G', type: 'disk' },
  { name: 'sdb1', parent: 'sdb', maj: 8, min: 17, size: '10G', type: 'part', fstype: 'ext4', fsver: '1.0', label: 'data', uuid: 'e3a41f9c-6b0d-4a8e-b2c7-90d5f1a8c3e4' },
]
// what is on the file system of sdb1 the first time it is mounted, and its df figures
const SDB1_STATS = { type: 'ext4', size: 10218772, used: 24, avail: 9707810, inodes: 655360, iused: 11 }

function deviceOf(spec) {
  if (spec.startsWith('/dev/')) return DEVICES.find((d) => '/dev/' + d.name === spec) ?? null
  if (spec.startsWith('UUID=')) return DEVICES.find((d) => d.uuid && d.uuid.toLowerCase() === spec.slice(5).toLowerCase()) ?? null
  if (spec.startsWith('LABEL=')) return DEVICES.find((d) => d.label && d.label === spec.slice(6)) ?? null
  return null
}
const mountOfDev = (sh, dev) => sh.mounts.find((m) => m.dev === dev)
const mountAt = (sh, abs) => sh.mounts.find((m) => m.mount === abs)

function deviceRoot(sh, dev) {
  if (sh.devRoots[dev]) return sh.devRoots[dev]
  const rootDir = newDir(sh.fs, { owner: 'root', group: 'root', mode: 'rwxr-xr-x', mtime: '2026-11-20 10:00' })
  rootDir.children['lost+found'] = newDir(sh.fs, { owner: 'root', group: 'root', mode: 'rwx------', size: 16384, mtime: '2026-11-20 10:00' })
  const notes = 'Second disk: old project archives\n'
  rootDir.children['notes.txt'] = newFile(sh.fs, notes, { owner: 'root', group: 'root', mode: 'rw-r--r--', mtime: '2026-11-20 10:05' })
  sh.devRoots[dev] = rootDir
  return rootDir
}

const OPT_ORDER = ['ro', 'rw', 'nosuid', 'nodev', 'noexec', 'sync', 'noatime', 'relatime']
function normOpts(list) {
  const set = new Set(list.filter((o) => o && o !== 'defaults' && o !== 'remount'))
  const known = OPT_ORDER.filter((o) => set.has(o) && !(o === 'rw' && set.has('ro')))
  const out = set.has('ro') ? known : ['rw', ...known.filter((o) => o !== 'rw')]
  if (!out.includes('noatime') && !out.includes('relatime')) out.push('relatime')
  return [...new Set([...out, ...[...set].filter((o) => !OPT_ORDER.includes(o))])].join(',')
}

const MOUNT_BAD_FS = (dir, dev) => `mount: ${dir}: wrong fs type, bad option, bad superblock on ${dev}, missing codepage or helper program, or other error.`

// fstab lines as { spec, dir, type, opts: [] }
function readFstab(sh) {
  const node = getNode(sh.fs, '/etc/fstab')
  if (!node || node.type !== 'file') return []
  return linesOf(node.content)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split(/\s+/))
    .filter((w) => w.length >= 4)
    .map((w) => ({ spec: w[0], dir: w[1], type: w[2], opts: w[3].split(',') }))
}

// mounts spec on dir. Returns an error line or null
function doMount(sh, spec, dirArg, type, optList, shownDir = dirArg) {
  const dir = resolve(sh.cwd, dirArg)
  if (!isRoot()) return `mount: ${shownDir}: must be superuser to use mount.`
  const dev = deviceOf(spec)
  if (!dev) return spec.startsWith('/dev/') ? `mount: ${shownDir}: special device ${spec} does not exist.` : `mount: ${shownDir}: can't find ${spec}.`
  const node = getNode(sh.fs, dir)
  if (!node) return `mount: ${shownDir}: mount point does not exist.`
  if (node.type !== 'dir') return `mount: ${shownDir}: mount point is not a directory.`
  if (!dev.fstype || (type && type !== 'auto' && type !== dev.fstype)) return MOUNT_BAD_FS(shownDir, spec)
  if (mountAt(sh, dir) || mountOfDev(sh, '/dev/' + dev.name)) return `mount: ${shownDir}: ${spec} already mounted or mount point busy.`
  const { dir: parentPath, name } = splitPath(dir)
  const parent = getNode(sh.fs, parentPath)
  if (!parent || !name) return `mount: ${shownDir}: mount point is busy.`
  sh.mountStash[dir] = parent.children[name]
  parent.children[name] = deviceRoot(sh, '/dev/' + dev.name)
  const stats = dev.name === 'sdb1' ? SDB1_STATS : { type: dev.fstype, size: 1000000, used: 100, avail: 900000, inodes: 0, iused: 0 }
  sh.mounts.push({ dev: '/dev/' + dev.name, mount: dir, ...stats, opts: normOpts(optList) })
  return null
}

function mountListing(sh, typeFilter) {
  const rows = []
  const line = (dev, mnt, type, opts) => `${dev} on ${mnt} type ${type} (${opts})`
  const types = typeFilter ? typeFilter.split(',') : null
  const add = (dev, mnt, type, opts) => (!types || types.includes(type)) && rows.push(line(dev, mnt, type, opts))
  add('sysfs', '/sys', 'sysfs', 'rw,nosuid,nodev,noexec,relatime')
  add('proc', '/proc', 'proc', 'rw,nosuid,nodev,noexec,relatime')
  for (const m of sh.mounts) {
    add(m.dev, m.mount, m.type, m.opts)
    if (m.mount === '/dev') add('devpts', '/dev/pts', 'devpts', 'rw,nosuid,noexec,relatime,gid=5,mode=620,ptmxmode=000')
    if (m.mount === '/run/lock') add('cgroup2', '/sys/fs/cgroup', 'cgroup2', 'rw,nosuid,nodev,noexec,relatime,nsdelegate,memory_recursiveprot')
  }
  return rows
}

function mountCommand(sh, args) {
  const flags = new Set()
  const vals = {}
  const rest = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '-t' || a === '-o') {
      if (args[i + 1] === undefined) return err(`mount: option requires an argument -- '${a[1]}'`, "Try 'mount --help' for more information.")
      vals[a[1]] = args[++i]
    } else if (a.startsWith('-t') && a.length > 2) vals.t = a.slice(2)
    else if (a.startsWith('-o') && a.length > 2) vals.o = a.slice(2)
    else if (a === '-a' || a === '--all') flags.add('a')
    else if (a === '-V' || a === '--version') return { out: ['mount from util-linux 2.39.3 (libmount 2.39.3: selinux, smack, btrfs, verity, namespaces, idmapping, assert, debug)'] }
    else if (a === '-r' || a === '-w' || a === '-v' || a === '-n') continue
    else if (a.startsWith('-') && a.length > 1) return err(`mount: invalid option -- '${a.replace(/^-+/, '')}'`, "Try 'mount --help' for more information.")
    else rest.push(a)
  }
  const optList = vals.o ? vals.o.split(',') : []

  if (flags.has('a')) {
    if (!isRoot()) return err('mount: only root can do that')
    const out = []
    let failed = false
    for (const e of readFstab(sh)) {
      if (e.type === 'swap' || e.dir === 'none' || e.opts.includes('noauto')) continue
      if (mountAt(sh, resolve(sh.cwd, e.dir))) continue
      const e1 = doMount(sh, e.spec, e.dir, e.type, e.opts)
      if (e1) {
        out.push(e1)
        failed = true
      }
    }
    return { out, fail: failed }
  }
  if (!rest.length) {
    if (optList.length) return err('mount: bad usage', "Try 'mount --help' for more information.")
    return { out: mountListing(sh, vals.t) }
  }
  if (rest.length > 2) return err('mount: bad usage', "Try 'mount --help' for more information.")

  if (optList.includes('remount')) {
    const dir = resolve(sh.cwd, rest[rest.length - 1])
    if (!isRoot()) return err(`mount: ${rest[rest.length - 1]}: must be superuser to use mount.`)
    const m = mountAt(sh, dir)
    if (!m) return err(`mount: ${rest[rest.length - 1]}: mount point not mounted or bad option.`)
    const keep = m.opts.split(',').filter((o) => o !== 'rw' && o !== 'ro')
    m.opts = normOpts([...(optList.includes('ro') ? ['ro'] : ['rw']), ...keep, ...optList.filter((o) => o !== 'ro' && o !== 'rw')])
    return { out: [] }
  }

  let spec
  let dirArg
  let type = vals.t
  let opts = optList
  if (rest.length === 1) {
    const hit = readFstab(sh).find((e) => e.dir === rest[0] || resolve(sh.cwd, e.dir) === resolve(sh.cwd, rest[0]) || e.spec === rest[0])
    if (!hit) return err(`mount: ${rest[0]}: can't find in /etc/fstab.`)
    spec = hit.spec
    dirArg = hit.dir
    type = type ?? hit.type
    opts = [...hit.opts, ...optList]
  } else [spec, dirArg] = rest
  const e1 = doMount(sh, spec, dirArg, type, opts, rest.length === 1 ? rest[0] : dirArg)
  return e1 ? err(e1) : { out: [] }
}

function umountCommand(sh, args) {
  const targets = args.filter((a) => !a.startsWith('-'))
  if (!targets.length) return err('umount: no mountpoint specified.')
  const out = []
  let failed = false
  for (const t of targets) {
    if (!isRoot()) {
      out.push(`umount: ${t}: must be superuser to unmount.`)
      failed = true
      continue
    }
    const abs = resolve(sh.cwd, t)
    const m = t.startsWith('/dev/') ? mountOfDev(sh, t) : mountAt(sh, abs)
    if (!m) {
      out.push(`umount: ${t}: not mounted.`)
      failed = true
      continue
    }
    if (m.system || sh.cwd === m.mount || sh.cwd.startsWith(m.mount + '/')) {
      out.push(`umount: ${m.mount}: target is busy.`)
      failed = true
      continue
    }
    const { dir: parentPath, name } = splitPath(m.mount)
    const parent = getNode(sh.fs, parentPath)
    if (parent && sh.mountStash[m.mount]) parent.children[name] = sh.mountStash[m.mount]
    delete sh.mountStash[m.mount]
    sh.mounts = sh.mounts.filter((x) => x !== m)
  }
  return { out, fail: failed }
}

/* ---------- lsblk ---------- */

const COLS = {
  NAME: { head: 'NAME', left: true },
  'MAJ:MIN': { head: 'MAJ:MIN', special: true },
  RM: { head: 'RM' },
  SIZE: { head: 'SIZE' },
  RO: { head: 'RO' },
  TYPE: { head: 'TYPE', left: true },
  MOUNTPOINTS: { head: 'MOUNTPOINTS', left: true },
  MOUNTPOINT: { head: 'MOUNTPOINT', left: true },
  FSTYPE: { head: 'FSTYPE', left: true },
  FSVER: { head: 'FSVER', left: true },
  LABEL: { head: 'LABEL', left: true },
  UUID: { head: 'UUID', left: true },
  FSAVAIL: { head: 'FSAVAIL' },
  'FSUSE%': { head: 'FSUSE%' },
}

function lsblkCommand(sh, args) {
  const flags = new Set()
  let cols = null
  const only = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '-o' || a === '--output') {
      if (args[i + 1] === undefined) return err("lsblk: option requires an argument -- 'o'")
      cols = args[++i].toUpperCase().split(',')
    } else if (a.startsWith('--output=')) cols = a.slice(9).toUpperCase().split(',')
    else if (a.startsWith('-') && a.length > 1 && !a.startsWith('--')) {
      for (const ch of a.slice(1)) {
        if ('flndab'.includes(ch)) flags.add(ch)
        else return err(`lsblk: invalid option -- '${ch}'`, "Try 'lsblk --help' for more information.")
      }
    } else if (a.startsWith('--')) return err(`lsblk: unrecognized option '${a}'`, "Try 'lsblk --help' for more information.")
    else only.push(a)
  }
  const list = flags.has('l')
  if (!cols) cols = flags.has('f') ? ['NAME', 'FSTYPE', 'FSVER', 'LABEL', 'UUID', 'FSAVAIL', 'FSUSE%', 'MOUNTPOINTS'] : ['NAME', 'MAJ:MIN', 'RM', 'SIZE', 'RO', 'TYPE', 'MOUNTPOINTS']
  for (const c of cols) if (!COLS[c]) return err(`lsblk: unknown column: ${c}`)

  let roots = DEVICES.filter((d) => !d.parent)
  if (only.length) {
    roots = []
    for (const o of only) {
      const dev = DEVICES.find((d) => '/dev/' + d.name === o)
      if (!dev) return err(`lsblk: ${o}: not a block device`)
      roots.push(dev)
    }
  }
  const rows = []
  const cell = (d, c, label) => {
    const m = mountOfDev(sh, '/dev/' + d.name)
    switch (c) {
      case 'NAME': return label
      case 'MAJ:MIN': return `${String(d.maj).padStart(3)}:${String(d.min).padEnd(3)}`
      case 'RM': return '0'
      case 'SIZE': return d.size
      case 'RO': return m && /(^|,)ro(,|$)/.test(m.opts) ? '1' : '0'
      case 'TYPE': return d.type
      case 'MOUNTPOINTS': case 'MOUNTPOINT': return m ? m.mount : ''
      case 'FSTYPE': return d.fstype ?? ''
      case 'FSVER': return d.fsver ?? ''
      case 'LABEL': return d.label ?? ''
      case 'UUID': return d.uuid ?? ''
      case 'FSAVAIL': return m ? human(m.avail * 1024) : ''
      case 'FSUSE%': return m ? Math.round((m.used * 100) / m.size) + '%' : ''
      default: return ''
    }
  }
  const walk = (d, prefix, last, top) => {
    const label = list || top ? d.name : prefix + (last ? '└─' : '├─') + d.name
    rows.push(cols.map((c) => cell(d, c, label)))
    if (flags.has('d') || only.length && top && DEVICES.some((x) => x.name === d.name && x.parent)) return
    const kids = DEVICES.filter((x) => x.parent === d.name)
    kids.forEach((k, i) => walk(k, '', i === kids.length - 1, false))
  }
  roots.forEach((r) => walk(r, '', false, true))
  const head = cols.map((c) => COLS[c].head)
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => [...r[i]].length)))
  const fmt = (r) =>
    r
      .map((v, i) => {
        const c = COLS[cols[i]]
        const pad = widths[i] - [...v].length
        return c.left || c.special ? v + ' '.repeat(pad) : ' '.repeat(pad) + v
      })
      .join(' ')
      .replace(/\s+$/, '')
  return { out: [...(flags.has('n') ? [] : [fmt(head)]), ...rows.map(fmt)] }
}

export const pkgCommands = {
  apt: (sh, args) => aptCommand(sh, args, false),
  'apt-get': (sh, args) => aptCommand(sh, args, true),
  dpkg: dpkgCommand,
  dnf: dnfCommand,
  mount: mountCommand,
  umount: umountCommand,
  lsblk: lsblkCommand,
}
Object.assign(setupCommands, pkgCommands)

