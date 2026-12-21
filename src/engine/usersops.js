// Users and permissions: whoami, id, chmod, chown, umask, sudo, su, exit, passwd, useradd.
// Accounts live on the shell (sh.accounts), so every fresh shell starts with just root and dev.

import { getNode, newDir, newFile, resolve } from './fs'
import { getIdentity, isRoot, modeFromOctal, octalFromMode, octalString, setIdentity } from './identity'
import { stamp } from './util'

const err = (...lines) => ({ out: lines, fail: true })
const absOf = (sh, p) => resolve(sh.cwd, p)

/* ---------- the account book ---------- */

export function createAccounts() {
  return {
    users: [
      { name: 'root', uid: 0, gid: 0, home: '/root', shell: '/bin/bash', hasPassword: false },
      { name: 'dev', uid: 1000, gid: 1000, home: '/home/dev', shell: '/bin/bash', hasPassword: true },
    ],
    groups: [
      { name: 'root', gid: 0, members: [] },
      { name: 'sudo', gid: 27, members: ['dev'] },
      { name: 'dev', gid: 1000, members: [] },
    ],
  }
}

export const findUser = (sh, name) => sh.accounts.users.find((u) => u.name === name)
const findGroup = (sh, name) => sh.accounts.groups.find((g) => g.name === name)
const groupById = (sh, gid) => sh.accounts.groups.find((g) => g.gid === gid)

// the primary group first, then every group the user was added to
export function groupsOf(sh, user) {
  const primary = groupById(sh, user.gid)
  const rest = sh.accounts.groups.filter((g) => g !== primary && g.members.includes(user.name))
  return [primary, ...rest].filter(Boolean)
}

export function identityOf(sh, name) {
  const u = findUser(sh, name)
  const gs = groupsOf(sh, u)
  return { name, group: gs[0].name, groups: gs.map((g) => g.name), umask: sh.umask }
}

export const uidOf = (sh, name) => findUser(sh, name)?.uid ?? 0
export const gidOfGroup = (sh, name) => findGroup(sh, name)?.gid ?? 0

/* ---------- docs ---------- */

export const userDocs = {
  whoami: { short: 'print the current user name', synopsis: 'whoami', desc: 'Print the name of the user the command runs as.', options: [] },
  id: {
    short: 'print user and group ids',
    synopsis: 'id [OPTION]... [USER]',
    desc: 'Print the user id, group id and the groups of USER (you, by default).',
    options: [['-u', 'print only the user id'], ['-g', 'print only the group id'], ['-G', 'print all group ids'], ['-n', 'print names instead of numbers']],
  },
  chmod: {
    short: 'change file mode bits',
    synopsis: 'chmod [OPTION]... MODE FILE...',
    desc: 'Change who may read (r), write (w) or run (x) each FILE. MODE is a number such as 644 (r=4, w=2, x=1, added up for owner, group and others) or letters such as u+x, go-w and a=r.',
    options: [['-R', 'change files and directories recursively'], ['-v', 'say what changed for every file']],
  },
  chown: {
    short: 'change file owner and group',
    synopsis: 'chown [OPTION]... [OWNER][:[GROUP]] FILE...',
    desc: 'Change the owner and/or the group of each FILE. Only root may give a file to someone else.',
    options: [['-R', 'operate on files and directories recursively'], ['-v', 'say what changed for every file']],
  },
  umask: {
    short: 'show or set the file creation mask',
    synopsis: 'umask [-S] [MODE]',
    desc: 'The mask says which permission bits NEW files and directories do not get. New files start from 666 and new directories from 777, minus the mask.',
    options: [['-S', 'show the result in letters (u=rwx,g=rx,o=rx)']],
  },
  sudo: {
    short: 'run a command as another user, root by default',
    synopsis: 'sudo [-u USER] COMMAND [ARGUMENT]...',
    desc: 'Run one command with the privileges of USER. You must be allowed to: on Ubuntu that means being in the sudo group.',
    options: [['-u USER', 'run the command as USER instead of root']],
  },
  su: {
    short: 'switch to another user',
    synopsis: 'su [-] [USER]',
    desc: 'Start a session as USER (root by default). Unless you are root you need that account\'s password. Leave with exit.',
    options: [['-', 'also go to the user\'s home directory, as a full login would']],
  },
  exit: { short: 'leave the current session', synopsis: 'exit', desc: 'Leave the shell you got from su and go back to the one before it.', options: [] },
  passwd: {
    short: 'change a user password',
    synopsis: 'passwd [USER]',
    desc: 'Set the password of USER (yourself, by default). Only root may change somebody else\'s. The prompts are simulated here: nothing is typed.',
    options: [],
  },
  useradd: {
    short: 'create a new user',
    synopsis: 'useradd [OPTION]... LOGIN',
    desc: 'Create a new account. It starts with no password, so nobody can log in as it until passwd sets one. Only root may do this.',
    options: [
      ['-m', 'create the home directory'],
      ['-s SHELL', 'login shell of the new user'],
      ['-g GROUP', 'primary group (an existing one)'],
      ['-G LIST', 'extra groups, separated by commas'],
    ],
  },
}

/* ---------- whoami and id ---------- */

function whoami() {
  return { out: [getIdentity().name] }
}

function idCommand(sh, args) {
  const flags = new Set()
  const names = []
  for (const a of args) {
    if (a.startsWith('-') && a.length > 1) {
      for (const ch of a.slice(1)) {
        if (!'ugGnr'.includes(ch)) return err(`id: invalid option -- '${ch}'`, "Try 'id --help' for more information.")
        flags.add(ch)
      }
    } else names.push(a)
  }
  const who = names[0] ?? getIdentity().name
  const user = findUser(sh, who)
  if (!user) return err(`id: '${who}': no such user`)
  const gs = groupsOf(sh, user)
  const withName = flags.has('n')
  if (flags.has('u')) return { out: [withName ? user.name : String(user.uid)] }
  if (flags.has('g')) return { out: [withName ? gs[0].name : String(gs[0].gid)] }
  if (flags.has('G')) return { out: [gs.map((g) => (withName ? g.name : g.gid)).join(' ')] }
  const list = gs.map((g) => `${g.gid}(${g.name})`).join(',')
  return { out: [`uid=${user.uid}(${user.name}) gid=${gs[0].gid}(${gs[0].name}) groups=${list}`] }
}

/* ---------- chmod ---------- */

const CLASS_BITS = { u: 0o700, g: 0o070, o: 0o007 }

// the new permission number for `spec`, or { error }
function newModeNumber(spec, node, umask) {
  const bad = { error: 'invalid' }
  if (/^[0-7]+$/.test(spec)) {
    if (spec.length > 4) return bad
    const n = parseInt(spec, 8)
    if (n & 0o7000 & ~0o1000) return { error: 'special' }
    return { value: n }
  }
  let cur = octalFromMode(node.mode)
  for (const clause of spec.split(',')) {
    const m = /^([ugoa]*)((?:[-+=][rwxXstugo]*)+)$/.exec(clause)
    if (!m) return bad
    const noWho = m[1] === ''
    let who = 0
    for (const ch of noWho ? 'a' : m[1]) who |= ch === 'a' ? 0o777 : CLASS_BITS[ch]
    if (noWho) who &= ~umask // with no u/g/o/a given, bits in the umask are left alone
    for (const [, op, letters] of m[2].matchAll(/([-+=])([rwxXstugo]*)/g)) {
      let p = 0
      let sticky = false
      for (const ch of letters) {
        if (ch === 'r') p |= 4
        else if (ch === 'w') p |= 2
        else if (ch === 'x') p |= 1
        else if (ch === 'X') p |= node.type === 'dir' || cur & 0o111 ? 1 : 0
        else if (ch === 't') sticky = true
        else if (ch === 's') return { error: 'special' }
        else p |= (cur >> (ch === 'u' ? 6 : ch === 'g' ? 3 : 0)) & 7
      }
      const bits = ((p << 6) | (p << 3) | p) & who
      if (op === '+') cur |= bits
      else if (op === '-') cur &= ~bits
      else cur = (cur & ~who) | bits
      if (sticky) cur = op === '-' ? cur & ~0o1000 : cur | 0o1000
    }
  }
  return { value: cur }
}

function chmodCommand(sh, args) {
  let recursive = false
  let verbose = false
  const rest = []
  let spec = null
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--recursive') recursive = true
    else if (a === '--verbose') verbose = true
    else if (spec === null && /^-[Rvcf]+$/.test(a)) {
      if (a.includes('R')) recursive = true
      if (a.includes('v')) verbose = true
    } else if (spec === null) spec = a
    else rest.push(a)
  }
  if (spec === null) return err('chmod: missing operand', "Try 'chmod --help' for more information.")
  if (!rest.length) return err(`chmod: missing operand after '${spec}'`, "Try 'chmod --help' for more information.")
  const me = getIdentity()
  const probe = newModeNumber(spec, { type: 'file', mode: 'rw-r--r--' }, me.umask) // reject a bad MODE before touching any file
  if (probe.error === 'invalid') return err(`chmod: invalid mode: '${spec}'`, "Try 'chmod --help' for more information.")
  if (probe.error === 'special') return err('chmod: setuid and setgid bits are not simulated here (a leading 1 for the sticky bit is)')
  const out = []
  let failed = false

  const apply = (node, label) => {
    const r = newModeNumber(spec, node, me.umask)
    if (!isRoot() && node.owner !== me.name) {
      out.push(`chmod: changing permissions of '${label}': Operation not permitted`)
      failed = true
      return
    }
    const before = node.mode
    node.mode = modeFromOctal(r.value)
    if (verbose) {
      out.push(
        before === node.mode
          ? `mode of '${label}' retained as ${octalString(before)} (${before})`
          : `mode of '${label}' changed from ${octalString(before)} (${before}) to ${octalString(node.mode)} (${node.mode})`
      )
    }
    if (recursive && node.type === 'dir') {
      for (const name of Object.keys(node.children).sort()) {
        const child = node.children[name]
        if (child.type === 'link') continue // -R never follows symlinks it finds inside
        apply(child, label.replace(/\/+$/, '') + '/' + name)
      }
    }
  }

  for (const a of rest) {
    const node = getNode(sh.fs, absOf(sh, a))
    if (!node) {
      out.push(`chmod: cannot access '${a}': No such file or directory`)
      failed = true
      continue
    }
    apply(node, a)
  }
  return { out, fail: failed }
}

/* ---------- chown ---------- */

function chownCommand(sh, args) {
  let recursive = false
  let verbose = false
  const rest = []
  for (const a of args) {
    if (a === '--recursive') recursive = true
    else if (a === '--verbose') verbose = true
    else if (/^-[Rv]+$/.test(a) && rest.length === 0) {
      if (a.includes('R')) recursive = true
      if (a.includes('v')) verbose = true
    } else if (a.startsWith('-') && a.length > 1 && rest.length === 0) return err(`chown: invalid option -- '${a.replace(/^-+/, '')}'`, "Try 'chown --help' for more information.")
    else rest.push(a)
  }
  if (!rest.length) return err('chown: missing operand', "Try 'chown --help' for more information.")
  if (rest.length === 1) return err(`chown: missing operand after '${rest[0]}'`, "Try 'chown --help' for more information.")
  const [spec, ...files] = rest

  const colon = spec.indexOf(':')
  const ownerPart = colon < 0 ? spec : spec.slice(0, colon)
  const groupPart = colon < 0 ? null : spec.slice(colon + 1)
  let newOwner = null
  let newGroup = null
  if (ownerPart) {
    const u = findUser(sh, ownerPart)
    if (!u) return err(`chown: invalid user: '${spec}'`)
    newOwner = u.name
    if (colon >= 0 && groupPart === '') newGroup = groupById(sh, u.gid).name // "user:" means that user's own group
  }
  if (groupPart) {
    if (!findGroup(sh, groupPart)) return err(`chown: invalid group: '${spec}'`)
    newGroup = groupPart
  }

  const me = getIdentity()
  const out = []
  let failed = false

  const apply = (node, label) => {
    const owner = newOwner ?? node.owner
    const group = newGroup ?? node.group
    const changes = owner !== node.owner || group !== node.group
    if (changes && !isRoot()) {
      // an owner may only hand the group to another group they belong to; nothing else
      const ok = node.owner === me.name && owner === node.owner && me.groups.includes(group)
      if (!ok) {
        out.push(`chown: changing ownership of '${label}': Operation not permitted`)
        failed = true
        return
      }
    }
    const was = `${node.owner}:${node.group}`
    node.owner = owner
    node.group = group
    if (verbose) out.push(changes ? `changed ownership of '${label}' from ${was} to ${owner}:${group}` : `ownership of '${label}' retained as ${was}`)
    if (recursive && node.type === 'dir') {
      for (const name of Object.keys(node.children).sort()) {
        if (node.children[name].type !== 'link') apply(node.children[name], label.replace(/\/+$/, '') + '/' + name)
      }
    }
  }

  for (const a of files) {
    const node = getNode(sh.fs, absOf(sh, a))
    if (!node) {
      out.push(`chown: cannot access '${a}': No such file or directory`)
      failed = true
      continue
    }
    apply(node, a)
  }
  return { out, fail: failed }
}

/* ---------- umask ---------- */

function umaskCommand(sh, args) {
  const symbolic = args.includes('-S')
  const value = args.find((a) => a !== '-S')
  if (value === undefined) {
    if (!symbolic) return { out: [sh.umask.toString(8).padStart(4, '0')] }
    const cls = (shift) => {
      const left = 7 & ~(sh.umask >> shift)
      return (left & 4 ? 'r' : '') + (left & 2 ? 'w' : '') + (left & 1 ? 'x' : '')
    }
    return { out: [`u=${cls(6)},g=${cls(3)},o=${cls(0)}`] }
  }
  if (/^[0-9]+$/.test(value) && !/^[0-7]{1,4}$/.test(value)) return err(`bash: umask: ${value}: octal number out of range`)
  if (!/^[0-7]{1,4}$/.test(value)) return err(`bash: umask: ${value}: invalid symbolic mode operator`)
  sh.umask = parseInt(value, 8)
  sh.applyIdentity()
  return { out: [] }
}

/* ---------- sudo, su, exit ---------- */

const SHELL_ONLY = new Set(['cd', 'umask', 'exit', 'help', 'jobs', 'bg', 'fg', 'export', 'unset', 'alias', 'unalias', 'source', '.', 'type', 'exec'])

function sudoCommand(sh, args, stdin) {
  let target = 'root'
  let i = 0
  while (i < args.length && args[i].startsWith('-')) {
    const a = args[i]
    if (a === '--') {
      i++
      break
    }
    if (a === '-u') {
      if (args[i + 1] === undefined) return err("sudo: option requires an argument -- 'u'")
      target = args[i + 1]
      i += 2
    } else return err(`sudo: invalid option -- '${a.replace(/^-+/, '')}'`, "Try 'sudo --help' for more information.")
  }
  const [cmd, ...rest] = args.slice(i)
  if (!cmd) return err('usage: sudo [-u USER] COMMAND [ARGUMENT]...')

  const me = getIdentity()
  if (!isRoot() && !me.groups.includes('sudo')) return err(`${me.name} is not in the sudoers file.`)
  if (!findUser(sh, target)) return err(`sudo: unknown user ${target}`)
  // cd, umask, exit and the job commands belong to the shell itself, so there is no program for sudo to start
  if (SHELL_ONLY.has(cmd)) return err(`sudo: ${cmd}: command not found`)

  setIdentity(identityOf(sh, target))
  let res
  try {
    res = sh.dispatch(cmd, rest, stdin)
  } finally {
    sh.applyIdentity() // back to whoever the shell really is (su inside sudo may have changed that)
  }
  return res ?? err(`sudo: ${cmd}: command not found`)
}

function suCommand(sh, args) {
  let login = false
  let target = null
  for (const a of args) {
    if (a === '-' || a === '-l' || a === '--login') login = true
    else if (a.startsWith('-')) return err(`su: invalid option -- '${a.replace(/^-+/, '')}'`, "Try 'su --help' for more information.")
    else if (target === null) target = a
  }
  target = target ?? 'root'
  const acct = findUser(sh, target)
  if (!acct) return err(`su: user ${target} does not exist or the user entry does not contain all the required fields`)
  const out = []
  if (!isRoot()) {
    out.push('Password: ')
    if (!acct.hasPassword) return err(...out, 'su: Authentication failure')
  }
  sh.sessions.push({ user: sh.user, cwd: sh.cwd, prev: sh.prev })
  sh.user = target
  sh.applyIdentity()
  if (login) {
    const home = getNode(sh.fs, acct.home)
    if (home && home.type === 'dir') {
      sh.prev = sh.cwd
      sh.cwd = acct.home
    } else out.push(`su: warning: cannot change directory to ${acct.home}: No such file or directory`)
  }
  return { out }
}

function exitCommand(sh) {
  const back = sh.sessions.pop()
  if (!back) return { out: ['This practice shell has no earlier session to go back to. In a real terminal, exit closes the window.'] }
  sh.user = back.user
  sh.cwd = back.cwd
  sh.prev = back.prev
  sh.applyIdentity()
  return { out: ['exit'] }
}

/* ---------- passwd and useradd ---------- */

function passwdCommand(sh, args) {
  const me = getIdentity()
  const who = args[0] ?? me.name
  const acct = findUser(sh, who)
  if (!acct) return err(`passwd: user '${who}' does not exist`)
  if (!isRoot() && who !== me.name) return err(`passwd: You may not view or modify password information for ${who}.`)
  const out = []
  if (!isRoot()) out.push(`Changing password for ${who}.`, 'Current password: ')
  out.push('New password: ', 'Retype new password: ', 'passwd: password updated successfully')
  acct.hasPassword = true
  return { out }
}

const SKEL = [
  ['.bash_logout', 220],
  ['.bashrc', 3771],
  ['.profile', 807],
]

function useraddCommand(sh, args) {
  let makeHome = false
  let shell = '/bin/sh'
  let groupName = null
  let extra = []
  let name = null
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    const value = () => args[++i]
    if (a === '-m' || a === '--create-home') makeHome = true
    else if (a === '-s' || a === '-g' || a === '-G') {
      const v = value()
      if (v === undefined) return err(`useradd: option requires an argument -- '${a.slice(1)}'`)
      if (a === '-s') shell = v
      else if (a === '-g') groupName = v
      else extra = v.split(',').filter(Boolean)
    } else if (a.startsWith('-') && a.length > 1) return err(`useradd: invalid option -- '${a.replace(/^-+/, '')}'`, 'Usage: useradd [options] LOGIN')
    else name = a
  }
  if (!isRoot()) return err('useradd: Permission denied.', 'useradd: cannot lock /etc/passwd; try again later.')
  if (name === null) return err('Usage: useradd [options] LOGIN')
  if (!/^[a-z_][a-z0-9_-]{0,31}$/.test(name)) return err(`useradd: invalid user name '${name}'`)
  if (findUser(sh, name)) return err(`useradd: user '${name}' already exists`)
  if (groupName !== null && !findGroup(sh, groupName)) return err(`useradd: group '${groupName}' does not exist`)
  for (const g of extra) if (!findGroup(sh, g)) return err(`useradd: group '${g}' does not exist`)

  const uid = Math.max(999, ...sh.accounts.users.filter((u) => u.uid < 60000).map((u) => u.uid)) + 1
  let gid
  if (groupName !== null) gid = findGroup(sh, groupName).gid
  else {
    // every new user gets a private group of the same name (and the same number when free)
    gid = sh.accounts.groups.some((g) => g.gid === uid) ? Math.max(...sh.accounts.groups.map((g) => g.gid)) + 1 : uid
    sh.accounts.groups.push({ name, gid, members: [] })
  }
  const home = '/home/' + name
  sh.accounts.users.push({ name, uid, gid, home, shell, hasPassword: false })
  for (const g of extra) findGroup(sh, g).members.push(name)

  const t = stamp(sh)
  const passwd = getNode(sh.fs, '/etc/passwd')
  if (passwd && passwd.type === 'file') {
    passwd.content += `${name}:x:${uid}:${gid}::${home}:${shell}\n`
    passwd.size = passwd.content.length
    passwd.mtime = t
  }
  if (makeHome) {
    const homes = getNode(sh.fs, '/home')
    const dir = newDir(sh.fs, { owner: name, group: groupById(sh, gid).name, mode: 'rwxr-xr-x', mtime: t })
    for (const [file, size] of SKEL) {
      dir.children[file] = newFile(sh.fs, '', { size, owner: name, group: groupById(sh, gid).name, mode: 'rw-r--r--', mtime: t })
    }
    homes.children[name] = dir
    homes.mtime = t
  }
  return { out: [] }
}

export const userCommands = {
  whoami,
  id: idCommand,
  chmod: chmodCommand,
  chown: chownCommand,
  umask: umaskCommand,
  sudo: sudoCommand,
  su: suCommand,
  exit: exitCommand,
  passwd: passwdCommand,
  useradd: useraddCommand,
}
