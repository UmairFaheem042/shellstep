import {
  HOME, cmpName, createFs, getNode, linkAbs, newFile, normalize, realPath, resolve, splitPath, toDisplay,
} from './fs'
import { canExec, canRead, canWrite, clsOf, fmtDate, human, lineText, plural, seg, stamp } from './util'
import { setIdentity } from './identity'
import { createAccounts, findUser, identityOf, userCommands, userDocs } from './usersops'
import { fileCommands, fileDocs } from './fileops'
import { searchCommands, searchDocs } from './searchops'
import { textCommands, textDocs } from './textops'
import { createProcState, freeJobId, parseSleep, procCommands, procDocs, startJob } from './procops'
import { createServiceState, serviceProcessExited, svcCommands, svcDocs } from './svcops'
import { monCommands, monDocs } from './monops'
import { createSchedState, schedCommands, schedDocs } from './schedops'
import { createNetState, netCommands, netDocs } from './netops'
import {
  ASSIGN_RE, SHELL_BUILTINS, aliasText, commandVisible, createSetupState, envMap, findOnPath, packageBinary, setVar, setupCommands, setupDocs, splitAssignment, withTempVars,
} from './setupops'

// built into bash itself, so running one on its own starts no new process
const BUILTIN_NAMES = SHELL_BUILTINS

const OPERATOR_TEXT = 'This practice shell does not support that operator yet.'

// an output line is a string, or an array of { t: text, c: colourClass } segments

/* ---------- built-in docs (for --help and man) ---------- */

const docs = {
  pwd: {
    short: 'print the current working directory',
    synopsis: 'pwd [-P]',
    desc: 'Print the full path of the directory you are in right now.',
    options: [['-P', 'print the real path, with every symlink resolved']],
  },
  cd: {
    short: 'change the working directory',
    synopsis: 'cd [DIR]',
    desc: 'Move to DIR. With no argument, go to your home directory.',
    options: [['-', 'go back to the previous directory']],
  },
  ls: {
    short: 'list directory contents',
    synopsis: 'ls [OPTION]... [FILE]...',
    desc: 'List information about the FILEs (the current directory by default).',
    options: [
      ['-a', 'do not ignore entries starting with .'],
      ['-l', 'use a long listing format'],
      ['-h', 'with -l, print sizes like 1K 234M 2G'],
      ['-i', 'print the inode number of each file'],
      ['-d', 'list directories themselves, not their contents'],
      ['-R', 'list subdirectories recursively'],
      ['-S', 'sort by file size, largest first'],
      ['-t', 'sort by time, newest first'],
      ['-r', 'reverse order while sorting'],
      ['-1', 'list one file per line'],
    ],
  },
  tree: {
    short: 'list contents of directories in a tree-like format',
    synopsis: 'tree [-a] [-L level] [DIR]',
    desc: 'Draw a directory and everything below it, then count the files and folders.',
    options: [['-a', 'also show hidden files'], ['-L n', 'descend only n levels deep']],
  },
  echo: {
    short: 'display a line of text',
    synopsis: 'echo [-e] [STRING]...',
    desc: 'Print the STRINGs, separated by spaces.',
    options: [['-e', 'turn \\n and \\t into a new line and a tab']],
  },
  hostname: { short: 'show the machine name', synopsis: 'hostname', desc: 'Print the name of this machine.', options: [] },
  uname: {
    short: 'print system information',
    synopsis: 'uname [OPTION]...',
    desc: 'Print details about the running kernel and machine.',
    options: [['-a', 'print everything'], ['-r', 'kernel release'], ['-s', 'kernel name'], ['-m', 'hardware type'], ['-n', 'network node name']],
  },
  clear: { short: 'clear the terminal screen', synopsis: 'clear', desc: 'Clear the screen. Ctrl+L does the same.', options: [] },
  man: { short: 'show the manual page for a command', synopsis: 'man COMMAND', desc: 'Show the full manual for COMMAND.', options: [] },
  ...fileDocs,
  ...userDocs,
  ...searchDocs,
  ...textDocs,
  ...procDocs,
  ...svcDocs,
  ...monDocs,
  ...schedDocs,
  ...setupDocs,
  ...netDocs,
}

function helpText(name) {
  const x = docs[name]
  const out = [`Usage: ${x.synopsis}`, x.desc]
  if (x.options.length) {
    out.push('', 'Options:')
    x.options.forEach(([flag, text]) => out.push(`  ${flag.padEnd(9)}${text}`))
  }
  return out
}

function manText(name) {
  const x = docs[name]
  const out = ['NAME', `    ${name} - ${x.short}`, '', 'SYNOPSIS', `    ${x.synopsis}`, '', 'DESCRIPTION', `    ${x.desc}`]
  if (x.options.length) {
    out.push('', 'OPTIONS')
    x.options.forEach(([flag, text]) => out.push(`    ${flag.padEnd(9)}${text}`))
  }
  out.push('', '(in a real terminal man opens a pager: press q to quit)')
  return out
}

/* ---------- tokenizer and globbing ---------- */

function tokenize(line, env) {
  const tokens = []
  let cur = ''
  let has = false
  let quoted = false
  let q = null

  const push = () => {
    if (!has) return
    let text = cur
    if (!quoted && (text === '~' || text.startsWith('~/'))) text = env.HOME + text.slice(1)
    tokens.push({ text, quoted })
    cur = ''
    has = false
    quoted = false
  }
  const readVar = (i) => {
    const rest = line.slice(i + 1)
    const braced = rest.match(/^\{([A-Za-z_][A-Za-z0-9_]*)\}/)
    if (braced) return { value: env[braced[1]] ?? '', next: i + 1 + braced[0].length }
    const m = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/)
    if (!m) return null
    return { value: env[m[0]] ?? '', next: i + 1 + m[0].length }
  }

  let i = 0
  while (i < line.length) {
    const ch = line[i]
    if (q) {
      if (ch === q) {
        q = null
        i++
      } else if (q === '"' && ch === '$') {
        const v = readVar(i)
        if (v) {
          cur += v.value
          i = v.next
        } else {
          cur += ch
          i++
        }
      } else {
        cur += ch
        i++
      }
      continue
    }
    if (ch === "'" || ch === '"') {
      q = ch
      has = true
      quoted = true
      i++
      continue
    }
    if (ch === '\\' && i + 1 < line.length) {
      cur += line[i + 1]
      has = true
      quoted = true
      i += 2
      continue
    }
    if (/\s/.test(ch)) {
      push()
      i++
      continue
    }
    if (ch === '>' && has && !quoted && /^[0-9]+$/.test(cur)) {
      // a word that is pure digits right up against `>` is a file-descriptor redirect, e.g. 2>
      const fd = cur
      cur = ''
      has = false
      let op = fd + '>'
      i++
      if (line[i] === '>') {
        op += '>'
        i++
      }
      tokens.push({ text: op, quoted: false, op: true })
      continue
    }
    if ('><|&;'.includes(ch)) {
      push()
      let op = ch
      if (line[i + 1] === ch && (ch === '>' || ch === '|' || ch === '&')) {
        op += ch
        i++
      }
      tokens.push({ text: op, quoted: false, op: true })
      i++
      continue
    }
    if (ch === '$') {
      const v = readVar(i)
      if (v) {
        cur += v.value
        has = true
        i = v.next
        continue
      }
    }
    cur += ch
    has = true
    i++
  }
  if (q) return { error: 'syntax error: unterminated quote' }
  push()
  return { tokens }
}

// the first word of a command is swapped for its alias text (bash does this once per name, so
// alias ls='ls -l' does not loop). Words after a leading NAME=value are not expanded: rare, and bash differs here
function expandAliases(sh, tokens, env, seen = new Set()) {
  const out = []
  let atStart = true
  for (const t of tokens) {
    if (t.op) {
      out.push(t)
      atStart = t.text === '|' || t.text === '&&' || t.text === ';' || t.text === '&'
      continue
    }
    const text = atStart && !t.quoted ? aliasText(sh, t.text) : undefined
    atStart = false
    if (text === undefined || seen.has(t.text)) {
      out.push(t)
      continue
    }
    const sub = tokenize(text, env)
    if (sub.error) {
      out.push(t)
      continue
    }
    out.push(...expandAliases(sh, sub.tokens, env, new Set([...seen, t.text])))
  }
  return out
}

function globExpand(text, cwd, root) {
  const slash = text.lastIndexOf('/')
  const dirPart = slash >= 0 ? text.slice(0, slash + 1) : ''
  const pat = text.slice(slash + 1)
  if (/[*?]/.test(dirPart)) return [text] // only the last path segment may contain wildcards
  const dir = getNode(root, resolve(cwd, dirPart || '.'))
  if (!dir || dir.type !== 'dir') return [text]
  const re = new RegExp(
    '^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'
  )
  const names = Object.keys(dir.children)
    .filter((n) => (n.startsWith('.') ? pat.startsWith('.') : true) && re.test(n))
    .sort(cmpName)
  return names.length ? names.map((n) => dirPart + n) : [text]
}

/* ---------- ls ---------- */

const LS_SHORT = new Set('alhRrtS1Aid'.split(''))
const LS_LONG = {
  '--all': 'a',
  '--almost-all': 'A',
  '--human-readable': 'h',
  '--recursive': 'R',
  '--reverse': 'r',
  '--inode': 'i',
  '--directory': 'd',
}

function parseLsArgs(args) {
  const flags = new Set()
  const paths = []
  let endOpts = false
  for (const a of args) {
    if (!endOpts && a === '--') {
      endOpts = true
      continue
    }
    if (!endOpts && a.startsWith('--')) {
      if (!LS_LONG[a]) return { error: [`ls: unrecognized option '${a}'`, "Try 'ls --help' for more information."] }
      flags.add(LS_LONG[a])
      continue
    }
    if (!endOpts && a.startsWith('-') && a.length > 1) {
      for (const ch of a.slice(1)) {
        if (!LS_SHORT.has(ch)) return { error: [`ls: invalid option -- '${ch}'`, "Try 'ls --help' for more information."] }
        flags.add(ch)
      }
      continue
    }
    paths.push(a)
  }
  return { flags, paths }
}

const sorter = (flags) => (a, b) => {
  if (flags.has('S') && b.node.size !== a.node.size) return b.node.size - a.node.size
  if (flags.has('t') && a.node.mtime !== b.node.mtime) return a.node.mtime < b.node.mtime ? 1 : -1
  return cmpName(a.name, b.name)
}

function collect(sh, node, abs, flags) {
  const showAll = flags.has('a')
  const almost = flags.has('A')
  let list = Object.entries(node.children)
    .filter(([n]) => showAll || almost || !n.startsWith('.'))
    .map(([name, child]) => ({ name, node: child, dir: abs }))
  list.sort(sorter(flags))
  if (showAll) {
    list = [
      { name: '.', node, dir: abs },
      { name: '..', node: getNode(sh.fs, normalize(abs + '/..')), dir: abs },
      ...list,
    ]
  }
  if (flags.has('r')) list.reverse()
  return list
}

// name of an entry as coloured segments; symlinks also show their target in long mode
function nameSegs(sh, e, long) {
  const n = e.node
  if (n.type !== 'link') return [seg(e.name, clsOf(n, e.name))]
  const real = getNode(sh.fs, linkAbs(e.dir, n))
  const out = [seg(e.name, real ? 'link' : 'broken')]
  if (long) out.push(seg(' -> '), seg(n.target, real ? clsOf(real, n.target.split('/').pop()) : 'broken'))
  return out
}

function formatEntries(sh, entries, flags) {
  if (!entries.length) return []
  const inode = flags.has('i')
  if (!flags.has('l')) {
    if (flags.has('1')) return entries.map((e) => [...(inode ? [seg(e.node.ino + ' ')] : []), ...nameSegs(sh, e, false)])
    const line = []
    entries.forEach((e, i) => {
      if (i) line.push(seg('  '))
      if (inode) line.push(seg(e.node.ino + ' '))
      line.push(...nameSegs(sh, e, false))
    })
    return [line]
  }
  const hum = flags.has('h')
  const rows = entries.map((entry) => ({
    ino: String(entry.node.ino),
    perms: (entry.node.type === 'dir' ? 'd' : entry.node.type === 'link' ? 'l' : '-') + entry.node.mode,
    links: String(
      entry.node.type === 'dir'
        ? 2 + Object.values(entry.node.children).filter((c) => c.type === 'dir').length
        : entry.node.nlink ?? 1
    ),
    owner: entry.node.owner,
    group: entry.node.group,
    size: hum ? human(entry.node.size) : String(entry.node.size),
    date: fmtDate(entry.node.mtime),
    entry,
  }))
  const w = (k) => Math.max(...rows.map((r) => r[k].length))
  const [iw, lw, ow, gw, sw] = [w('ino'), w('links'), w('owner'), w('group'), w('size')]
  return rows.map((r) => [
    seg(
      `${inode ? r.ino.padStart(iw) + ' ' : ''}${r.perms} ${r.links.padStart(lw)} ${r.owner.padEnd(ow)} ${r.group.padEnd(gw)} ${r.size.padStart(sw)} ${r.date} `
    ),
    ...nameSegs(sh, r.entry, true),
  ])
}

function totalLine(entries, flags) {
  const blocks = entries.reduce((sum, e) => sum + (e.node.size === 0 ? 0 : Math.max(4, Math.ceil(e.node.size / 4096) * 4)), 0)
  return `total ${flags.has('h') ? human(blocks * 1024) : blocks}`
}

function listDir(sh, out, label, abs, node, flags, header) {
  if (!canRead(node)) {
    out.push(`ls: cannot open directory '${label}': Permission denied`)
    return
  }
  if (header && out.length) out.push('')
  if (header) out.push(`${label}:`)
  const entries = collect(sh, node, abs, flags)
  if (flags.has('l')) out.push(totalLine(entries, flags))
  out.push(...formatEntries(sh, entries, flags))
  if (flags.has('R')) {
    const base = label.endsWith('/') ? label : label + '/'
    for (const e of entries) {
      if (e.node.type === 'dir' && e.name !== '.' && e.name !== '..') {
        listDir(sh, out, base + e.name, normalize(abs + '/' + e.name), e.node, flags, true)
      }
    }
  }
}

/* ---------- tree ---------- */

function walk(sh, node, path, prefix, depth, maxDepth, all, out, counts) {
  const names = Object.keys(node.children)
    .filter((n) => all || !n.startsWith('.'))
    .sort(cmpName)
  names.forEach((name, i) => {
    const last = i === names.length - 1
    const child = node.children[name]
    out.push([seg(prefix + (last ? '└── ' : '├── ')), ...nameSegs(sh, { name, node: child, dir: path }, true)])
    if (child.type === 'dir') {
      counts.dirs++
      if (!maxDepth || depth < maxDepth) {
        walk(sh, child, normalize(path + '/' + name), prefix + (last ? '    ' : '│   '), depth + 1, maxDepth, all, out, counts)
      }
    } else {
      counts.files++
    }
  })
}

/* ---------- commands ---------- */

const commands = {
  pwd: (sh, args) => {
    if (args.includes('-P')) return { out: [realPath(sh.fs, sh.cwd) ?? sh.cwd] }
    return { out: [sh.cwd] }
  },

  cd: (sh, a) => {
    if (a.length > 1) return { out: ['bash: cd: too many arguments'] }
    let target = a[0] ?? sh.home
    let print = false
    if (target === '-') {
      target = sh.prev
      print = true
    }
    const abs = resolve(sh.cwd, target)
    const node = getNode(sh.fs, abs)
    if (!node) return { out: [`bash: cd: ${a[0]}: No such file or directory`] }
    if (node.type !== 'dir') return { out: [`bash: cd: ${a[0]}: Not a directory`] }
    if (!canExec(node)) return { out: [`bash: cd: ${a[0]}: Permission denied`] }
    sh.prev = sh.cwd
    sh.cwd = abs
    return { out: print ? [abs] : [] }
  },

  ls: (sh, args) => {
    const parsed = parseLsArgs(args)
    if (parsed.error) return { out: parsed.error }
    const { flags, paths } = parsed
    const targets = paths.length ? paths : ['.']
    const out = []
    const files = []
    const dirs = []
    for (const p of targets) {
      const abs = resolve(sh.cwd, p)
      let node = getNode(sh.fs, abs, false)
      if (node && node.type === 'link' && !flags.has('l')) {
        node = getNode(sh.fs, abs, true)
        if (!node) {
          out.push(`ls: cannot access '${p}': No such file or directory`)
          continue
        }
      }
      if (!node) out.push(`ls: cannot access '${p}': No such file or directory`)
      else if (node.type !== 'dir' || flags.has('d')) files.push({ name: p, node, dir: splitPath(abs).dir })
      else dirs.push({ label: p, abs, node })
    }
    files.sort(sorter(flags))
    out.push(...formatEntries(sh, files, flags))
    dirs.sort((a, b) => cmpName(a.label, b.label))
    const header = targets.length > 1 || flags.has('R')
    for (const x of dirs) listDir(sh, out, x.label, x.abs, x.node, flags, header)
    return { out }
  },

  tree: (sh, args) => {
    let all = false
    let depth = 0
    let path = '.'
    for (let i = 0; i < args.length; i++) {
      const a = args[i]
      if (a === '-a') all = true
      else if (a === '-L') depth = parseInt(args[++i], 10) || 0
      else if (a.startsWith('-')) return { out: [`tree: invalid option ${a}`] }
      else path = a
    }
    const abs = resolve(sh.cwd, path)
    const node = getNode(sh.fs, abs)
    const out = [[seg(path, 'dir')]]
    const counts = { dirs: 0, files: 0 }
    if (!node || node.type !== 'dir' || !canRead(node)) {
      out[0] = [seg(`${path} [error opening dir]`)]
    } else {
      walk(sh, node, abs, '', 1, depth, all, out, counts)
    }
    out.push('', `${plural(counts.dirs, 'directory', 'directories')}, ${plural(counts.files, 'file', 'files')}`)
    return { out }
  },

  echo: (sh, args) => {
    const a = args.slice()
    let esc = false
    while (a.length && /^-[neE]+$/.test(a[0])) {
      if (a[0].includes('e')) esc = true
      a.shift()
    }
    let text = a.join(' ')
    if (esc) text = text.replace(/\\n/g, '\n').replace(/\\t/g, '\t')
    return { out: text.split('\n') }
  },

  hostname: () => ({ out: ['linux'] }),

  uname: (sh, args) => {
    const set = new Set()
    for (const a of args) {
      if (!a.startsWith('-')) return { out: [`uname: extra operand '${a}'`] }
      for (const ch of a.slice(1)) set.add(ch)
    }
    if (set.has('a')) return { out: ['Linux linux 6.8.0-generic #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux'] }
    if (!set.size) return { out: ['Linux'] }
    const parts = []
    if (set.has('s')) parts.push('Linux')
    if (set.has('n')) parts.push('linux')
    if (set.has('r')) parts.push('6.8.0-generic')
    if (set.has('m')) parts.push('x86_64')
    return { out: [parts.join(' ')] }
  },

  clear: () => ({ out: [], clear: true }),

  man: (sh, a) => {
    if (!a.length) return { out: ['What manual page do you want?'] }
    if (!docs[a[0]]) return { out: [`No manual entry for ${a[0]}`] }
    return { out: manText(a[0]) }
  },

  ...fileCommands,
  ...userCommands,
  ...searchCommands,
  ...textCommands,
  ...procCommands,
  ...svcCommands,
  ...monCommands,
  ...schedCommands,
  ...setupCommands,
  ...netCommands,

  help: () => ({
    out: [
      'Commands available in this practice shell:',
      '  pwd cd ls tree echo cat less head tail wc sort file stat',
      '  touch mkdir rmdir cp mv rm ln readlink',
      '  tar gzip gunzip zip unzip',
      '  grep find locate which whereis',
      '  nano vim uniq cut tr sed awk diff',
      '  whoami id hostname uname clear man help',
      '  chmod chown umask sudo su exit passwd useradd',
      '  ps top kill sleep jobs bg fg',
      '  systemctl journalctl',
      '  df du free uptime vmstat',
      '  crontab at atq atrm',
      '  apt apt-get dpkg dnf mount umount lsblk',
      '  export unset env printenv alias unalias source type command exec bash sh tee',
      '  ip ping ss curl ssh dig',
      '',
      'Redirect output into a file with > (replace) or >> (append).',
      'Redirect a file in as input with <, and errors out with 2> or 2>>.',
      'Chain commands with | (pipe), ; (then) and && (then, only if it worked).',
      'Try:  man ls   or   ls --help',
    ],
  }),
}

/* ---------- output redirection ---------- */

const ERROR_RE = /^(bash|ls|cat|tree|uname|cd|head|tail|wc|sort|cp|mv|rm|mkdir|rmdir|touch|ln|tar|gzip|gunzip|zip|unzip|stat|file|readlink|less|man|sudo|grep|find|locate|which|whereis|nano|vim|uniq|cut|tr|sed|awk|diff|chmod|chown|umask|su|passwd|useradd|id|top|sleep|systemctl|journalctl|df|du|free|uptime|vmstat|crontab|at|apt|apt-get|dpkg|dnf|mount|umount|lsblk|env|tee|exec|dpkg-query|ip|ping|ss|curl|ssh|dig): |: (No such file or directory|Permission denied|Operation not permitted|Is a directory|Not a directory|File exists|Directory not empty|Interactive authentication required\.)$| is not in the sudoers file\.$|^Try '|^(Failed to |Job for |Unit \S+ could not be found|Unknown command verb|Too few arguments|error: (unsupported|process ID|user name))|^(no crontab for |Cannot find jobid |Garbled time$|errors in crontab file)|^"[^"]*":\d+: bad |^[EW]: |^(No match for argument: |Error: (This command|Unable to find|No matching|Need a|The operation)|Operation aborted\.|(Object|Option|Device) "|RTNETLINK answers: |Warning: Failed to |kex_exchange_identification: |Permission denied, please try again\.$)|: Permission denied \(\S+\)\.$/

function resolveWriteTarget(sh, path) {
  const abs = resolve(sh.cwd, path)
  const { dir, name } = splitPath(abs)
  const parent = getNode(sh.fs, dir)
  if (!parent || parent.type !== 'dir' || !name) return { error: `bash: ${path}: No such file or directory` }
  const raw = parent.children[name]
  const node = getNode(sh.fs, abs)
  if (node && node.type === 'dir') return { error: `bash: ${path}: Is a directory` }
  if (!node && raw && raw.type === 'link') return { error: `bash: ${path}: No such file or directory` }
  return { parent, name, node }
}

// writes `body` (already newline-terminated or '') into the redirect target; returns an error string, or null
function writeBody(sh, rd, target, body) {
  const t = stamp(sh)
  let { parent, name, node } = target
  if (!node) {
    if (!canWrite(parent)) return `bash: ${rd.path}: Permission denied`
    node = newFile(sh.fs, '', { mtime: t })
    parent.children[name] = node
    parent.mtime = t
  } else if (!canWrite(node)) {
    return `bash: ${rd.path}: Permission denied`
  }
  node.content = rd.op.endsWith('>>') ? node.content + body : body
  node.size = node.content.length
  node.mtime = t
  return null
}

function applyRedirect(sh, rd, res) {
  const target = resolveWriteTarget(sh, rd.path)
  if (target.error) return { out: [target.error], fail: true }
  const failed = res.fail ?? (res.out.length > 0 && res.out.every((o) => typeof o === 'string' && ERROR_RE.test(o)))
  const body = failed || !res.out.length ? '' : res.out.map(lineText).join('\n') + '\n'
  const writeErr = writeBody(sh, rd, target, body)
  if (writeErr) return { out: [writeErr], fail: true }
  return { out: failed ? res.out : [] }
}

// `2>` / `2>>`: writes the already-separated error lines; always succeeds unless the target itself is unwritable
function applyErrRedirect(sh, rd, lines) {
  const target = resolveWriteTarget(sh, rd.path)
  if (target.error) return [target.error]
  const body = lines.length ? lines.map(lineText).join('\n') + '\n' : ''
  const writeErr = writeBody(sh, rd, target, body)
  return writeErr ? [writeErr] : null
}

function linesOfContent(content) {
  return content === '' ? [] : content.replace(/\n$/, '').split('\n')
}

// one command between `|`: its own words plus its own <, >, >>, 2>, 2>> redirects
function parseStage(toks) {
  let inPath = null
  let outRedir = null
  let errRedir = null
  const words = []
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    if (t.op) {
      const target = toks[i + 1]
      if (!target || target.op) return { error: ["bash: syntax error near unexpected token `newline'"] }
      if (t.text === '<') inPath = target.text
      else if (t.text === '>' || t.text === '>>') outRedir = { op: t.text, path: target.text }
      else if (t.text === '2>' || t.text === '2>>') errRedir = { op: t.text, path: target.text }
      else return { error: [OPERATOR_TEXT] }
      i++
    } else words.push(t)
  }
  return { words, inPath, outRedir, errRedir }
}

// `./script.sh` or `/usr/bin/whoami`: a command given as a path runs only if the x bit allows it
function runPath(sh, path, args, stdin) {
  const fail = (text) => ({ out: [`bash: ${path}: ${text}`], fail: true })
  const abs = resolve(sh.cwd, path)
  const node = getNode(sh.fs, abs)
  if (!node) return fail('No such file or directory')
  if (node.type === 'dir') return fail('Is a directory')
  if (!canExec(node) || (!node.binary && !canRead(node))) return fail('Permission denied')
  if (node.binary) return sh.runCommand(splitPath(abs).name, args, stdin) ?? fail('cannot execute binary file')
  // a script: each line runs in turn, as the user who started it (aliases are not expanded in scripts)
  const out = []
  const wasScript = sh.inScript
  sh.inScript = true
  try {
    for (const line of node.content.split('\n')) {
      if (!line.trim() || line.startsWith('#')) continue
      out.push(...sh.exec(line).out)
    }
  } finally {
    sh.inScript = wasScript
  }
  return { out }
}

// a `;`/`&&`-separated statement, itself one or more `|`-separated stages
function runPipeline(sh, tokens) {
  const stages = []
  let cur = []
  for (const t of tokens) {
    if (t.op && t.text === '|') {
      stages.push(cur)
      cur = []
    } else cur.push(t)
  }
  stages.push(cur)

  // every command on the line is a process while it runs, so ps can see it
  // (that is why `ps aux | grep node` also lists the grep itself)
  const procsOf = stages.map((toks) => {
    const p = parseStage(toks)
    const name = p.error ? null : p.words[0]?.text
    if (!name || (stages.length === 1 && BUILTIN_NAMES.has(name))) return null
    return { pid: sh.nextPid++, name, text: p.words.map((w) => w.text).join(' ') }
  })
  const saved = { siblings: sh.siblings, stage: sh.stage }
  sh.siblings = procsOf.filter(Boolean)
  try {
    return runStages(sh, stages, procsOf)
  } finally {
    sh.siblings = saved.siblings
    sh.stage = saved.stage
  }
}

function runStages(sh, stages, procsOf) {
  let stdin = null
  let res = { out: [] }
  for (const [si, stageToks] of stages.entries()) {
    sh.stage = procsOf[si]
    const parsed = parseStage(stageToks)
    if (parsed.error) return { out: parsed.error, fail: true }
    const { words, inPath, outRedir, errRedir } = parsed

    let effectiveStdin = stdin
    if (inPath) {
      const node = getNode(sh.fs, resolve(sh.cwd, inPath))
      if (!node) return { out: [`bash: ${inPath}: No such file or directory`], fail: true }
      if (node.type === 'dir') return { out: [`bash: ${inPath}: Is a directory`], fail: true }
      if (node.binary) return { out: [`bash: ${inPath}: binary file (contents not shown here)`], fail: true }
      if (!canRead(node)) return { out: [`bash: ${inPath}: Permission denied`], fail: true }
      effectiveStdin = linesOfContent(node.content)
    }

    // leading NAME=value words are assignments: alone they set shell variables, before a command they last for that one command
    let lead = 0
    while (lead < words.length && ASSIGN_RE.test(words[lead].text)) lead++
    const assigns = words.slice(0, lead).map((t) => splitAssignment(t.text, sh.home))
    const cmdWords = words.slice(lead)

    const args = cmdWords.flatMap((t) => (!t.quoted && /[*?]/.test(t.text) ? globExpand(t.text, sh.cwd, sh.fs) : [t.text]))
    if (!args.length) {
      for (const a of assigns) setVar(sh, a.name, a.value)
      res = { out: [] }
    } else {
      const [cmd, ...rest] = args
      const run = () =>
        sh.dispatch(cmd, rest, effectiveStdin) ?? {
          out: [`bash: ${cmd}: command not found`],
          fail: true,
        }
      res = assigns.length ? withTempVars(sh, assigns, run) : run()
    }

    if (errRedir) {
      const normal = []
      const errLines = []
      for (const o of res.out) (typeof o === 'string' && ERROR_RE.test(o) ? errLines : normal).push(o)
      const writeErr = applyErrRedirect(sh, errRedir, errLines)
      res = { ...res, out: writeErr ? [...normal, ...writeErr] : normal, fail: false }
    }

    if (outRedir) {
      res = applyRedirect(sh, outRedir, res)
      stdin = []
    } else {
      stdin = res.out.map(lineText)
    }
  }
  return res
}

// `cmd &`: sleep becomes a real job; anything else just runs to the end right away and reports Done
function runBackground(sh, toks) {
  const text = toks.map((t) => t.text).join(' ')
  const piped = toks.some((t) => t.op && t.text === '|')
  const stage = piped ? null : parseStage(toks)
  if (stage && !stage.error && stage.words[0]?.text === 'sleep' && !stage.inPath && !stage.outRedir && !stage.errRedir) {
    const args = stage.words.slice(1).map((w) => w.text)
    if (!parseSleep(args).error) return { out: startJob(sh, sh.nextPid++, ['sleep', ...args].join(' ')) }
  }
  const id = freeJobId(sh)
  const pid = sh.nextPid
  const res = runPipeline(sh, toks)
  const word = res.fail ? 'Exit 1' : 'Done'
  return { out: [`[${id}] ${pid}`, ...res.out, `[${id}]+  ${word.padEnd(24)}${text}`], fail: false }
}

/* ---------- the shell ---------- */

export function createShell(fs = createFs()) {
  const sh = {
    fs,
    cwd: HOME,
    prev: HOME,
    count: 0,
    tick: 0,
    accounts: createAccounts(), // users and groups; useradd adds to them
    user: 'dev', // who the prompt says you are (changed by su and exit)
    umask: 0o022,
    sessions: [], // earlier users, so exit can go back after su
    depth: 0, // nesting of sh.exec (a script runs its lines through it)
    ...createProcState(), // procs, pids, jobs: see procops.js
    ...createServiceState(), // services, journal: see svcops.js
    ...createSchedState(), // crontabs, at jobs: see schedops.js
    ...createSetupState(), // variables, aliases, packages, mounts: see setupops.js
    ...createNetState(), // hosts that ssh has already seen: see netops.js
    get home() {
      return findUser(sh, sh.user).home
    },
  }

  sh.onProcExit = (p, sig) => serviceProcessExited(sh, p, sig) // kill ended a process: tell systemd

  // make permission checks and new-file ownership use the user the shell is running as
  sh.applyIdentity = () => setIdentity(identityOf(sh, sh.user))

  // run a built-in command or an installed program by its name, without asking PATH (a full path like /bin/ls lands here)
  sh.runCommand = (cmd, args, stdin) => {
    const fn = commands[cmd]
    if (!fn) return packageBinary(sh, cmd, args)
    const asksHelp = cmd === 'sudo' ? args[0] === '--help' : args.includes('--help') && cmd !== 'echo'
    if (asksHelp && docs[cmd]) return { out: helpText(cmd) }
    return fn(sh, args, stdin)
  }

  // run one command by name or path; null when there is no such command (also used by sudo).
  // A bare name is looked up the way bash does it: shell builtins first, then the folders of PATH.
  sh.dispatch = (cmd, args, stdin) => {
    if (cmd.includes('/')) return runPath(sh, cmd, args, stdin)
    if (commands[cmd]) return SHELL_BUILTINS.has(cmd) || commandVisible(sh, cmd) ? sh.runCommand(cmd, args, stdin) : null
    const hit = findOnPath(sh, cmd)
    if (!hit) return null
    return hit.node.binary ? packageBinary(sh, cmd, args) : runPath(sh, hit.abs, args, stdin)
  }

  sh.env = () => envMap(sh)

  const ALLOWED_OPS = new Set(['>', '>>', '<', '|', '&&', ';', '&', '2>', '2>>'])

  sh.exec = (line) => {
    const trimmed = line.trim()
    if (!trimmed) return { out: [] }
    if (sh.depth >= 6) return { out: ['bash: scripts are nested too deeply'] }
    if (sh.depth === 0) {
      sh.count++
      sh.applyIdentity()
    }
    sh.depth++
    try {
      return runLine(trimmed)
    } finally {
      sh.depth--
    }
  }

  const runLine = (trimmed) => {
    const env = sh.env()
    const tk = tokenize(trimmed, env)
    if (tk.error) return { out: [`bash: ${tk.error}`] }
    if (!sh.inScript && Object.keys(sh.shAliases).length) tk.tokens = expandAliases(sh, tk.tokens, env)
    if (tk.tokens.some((t) => t.op && !ALLOWED_OPS.has(t.text))) return { out: [OPERATOR_TEXT] }

    // split into `;` / `&&` separated statements, each itself a `|` pipeline
    const stmts = []
    const connectors = []
    let cur = []
    for (const t of tk.tokens) {
      if (t.op && (t.text === ';' || t.text === '&&' || t.text === '&')) {
        stmts.push(cur)
        connectors.push(t.text)
        cur = []
      } else cur.push(t)
    }
    stmts.push(cur)

    let out = []
    let clear = false
    let prevFailed = false
    for (let s = 0; s < stmts.length; s++) {
      if (s > 0 && connectors[s - 1] === '&&' && prevFailed) continue
      if (!stmts[s].length && s > 0 && connectors[s - 1] === '&') continue // a trailing & leaves nothing after it
      const res = connectors[s] === '&' ? runBackground(sh, stmts[s]) : runPipeline(sh, stmts[s])
      if (res.clear) {
        out = []
        clear = true
        continue
      }
      out.push(...res.out)
      prevFailed = res.fail ?? (res.out.length > 0 && res.out.every((o) => typeof o === 'string' && ERROR_RE.test(o)))
    }
    return { out, clear }
  }

  sh.complete = (line) => {
    const m = line.match(/^(.*?)(\S*)$/)
    const before = m[1]
    const word = m[2]
    let cands = []
    let prefixPart = ''
    if (before.trim() === '') {
      cands = Object.keys(commands).filter((n) => n.startsWith(word)).sort()
    } else {
      const slash = word.lastIndexOf('/')
      prefixPart = word.slice(0, slash + 1)
      const base = word.slice(slash + 1)
      const dir = getNode(sh.fs, resolve(sh.cwd, prefixPart || '.'))
      if (dir && dir.type === 'dir') {
        cands = Object.entries(dir.children)
          .filter(([n]) => n.startsWith(base) && (base.startsWith('.') || !n.startsWith('.')))
          .map(([n, c]) => n + (c.type === 'dir' ? '/' : ''))
          .sort(cmpName)
      }
    }
    if (!cands.length) return { line, options: [] }
    if (cands.length === 1) {
      const c = cands[0]
      return { line: before + prefixPart + c + (c.endsWith('/') ? '' : ' '), options: [] }
    }
    let common = cands[0]
    for (const c of cands) while (!c.startsWith(common)) common = common.slice(0, -1)
    const stem = word.slice(prefixPart.length)
    return { line: before + prefixPart + common, options: common.length > stem.length ? [] : cands }
  }

  return sh
}

// Replays every command of steps 0..upto in a fresh shell (used by Watch mode).
// `partial` (optional): in the LAST step run only that many commands.
export function simulate(steps, upto, partial = null) {
  const sh = createShell()
  const lines = []
  let startCwd = sh.cwd
  steps.slice(0, upto + 1).forEach((s, i) => {
    if (i === upto) startCwd = sh.cwd
    ;(s.terminal || []).forEach((t, j) => {
      if (i === upto && partial !== null && j >= partial) return
      const cwd = toDisplay(sh.cwd, sh.home)
      const user = sh.user
      const res = sh.exec(t.cmd)
      if (res.clear) lines.length = 0
      else lines.push({ cwd, user, cmd: t.cmd, out: res.out, stepIndex: i, j, cwdAfter: sh.cwd })
    })
  })
  return { lines, cwd: sh.cwd, fs: sh.fs, startCwd, user: sh.user, home: sh.home }
}
