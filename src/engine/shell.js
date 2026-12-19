import { HOME, cmpName, createFs, getNode, normalize, resolve, toDisplay } from './fs'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const OPERATORS = ['|', '||', '&&', ';', '>', '>>', '<', '&']

// an output line is a string, or an array of { t: text, c: colourClass } segments
const seg = (t, c) => (c ? { t, c } : { t })
const clsOf = (node) => (node.type === 'dir' ? 'dir' : node.mode[2] === 'x' ? 'exec' : undefined)
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

function human(n) {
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

function fmtDate(s) {
  const [day, time] = s.split(' ')
  const [, m, dd] = day.split('-')
  return `${MONTHS[+m - 1]} ${String(+dd).padStart(2, ' ')} ${time}`
}

/* ---------- built-in docs (for --help and man) ---------- */

const docs = {
  pwd: { short: 'print the current working directory', synopsis: 'pwd', desc: 'Print the full path of the directory you are in right now.', options: [] },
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
  cat: { short: 'print files', synopsis: 'cat [FILE]...', desc: 'Print the contents of each FILE to the screen.', options: [] },
  echo: { short: 'display a line of text', synopsis: 'echo [STRING]...', desc: 'Print the STRINGs, separated by spaces.', options: [] },
  whoami: { short: 'print the current user name', synopsis: 'whoami', desc: 'Print the name of the user you are logged in as.', options: [] },
  hostname: { short: 'show the machine name', synopsis: 'hostname', desc: 'Print the name of this machine.', options: [] },
  id: { short: 'print user and group ids', synopsis: 'id', desc: 'Print your user id, group id and the groups you belong to.', options: [] },
  uname: {
    short: 'print system information',
    synopsis: 'uname [OPTION]...',
    desc: 'Print details about the running kernel and machine.',
    options: [['-a', 'print everything'], ['-r', 'kernel release'], ['-s', 'kernel name'], ['-m', 'hardware type'], ['-n', 'network node name']],
  },
  clear: { short: 'clear the terminal screen', synopsis: 'clear', desc: 'Clear the screen. Ctrl+L does the same.', options: [] },
  man: { short: 'show the manual page for a command', synopsis: 'man COMMAND', desc: 'Show the full manual for COMMAND.', options: [] },
}

function helpText(name) {
  const x = docs[name]
  const out = [`Usage: ${x.synopsis}`, x.desc]
  if (x.options.length) {
    out.push('', 'Options:')
    x.options.forEach(([flag, text]) => out.push(`  ${flag.padEnd(8)}${text}`))
  }
  return out
}

function manText(name) {
  const x = docs[name]
  const out = ['NAME', `    ${name} - ${x.short}`, '', 'SYNOPSIS', `    ${x.synopsis}`, '', 'DESCRIPTION', `    ${x.desc}`]
  if (x.options.length) {
    out.push('', 'OPTIONS')
    x.options.forEach(([flag, text]) => out.push(`    ${flag.padEnd(8)}${text}`))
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
    if (!quoted && (text === '~' || text.startsWith('~/'))) text = HOME + text.slice(1)
    tokens.push({ text, quoted })
    cur = ''
    has = false
    quoted = false
  }
  const readVar = (i) => {
    const m = line.slice(i + 1).match(/^[A-Za-z_][A-Za-z0-9_]*/)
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

const LS_SHORT = new Set('alhRrtS1A'.split(''))
const LS_LONG = {
  '--all': 'a',
  '--almost-all': 'A',
  '--human-readable': 'h',
  '--recursive': 'R',
  '--reverse': 'r',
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
    .map(([name, child]) => ({ name, node: child }))
  list.sort(sorter(flags))
  if (showAll) {
    list = [
      { name: '.', node },
      { name: '..', node: getNode(sh.fs, normalize(abs + '/..')) },
      ...list,
    ]
  }
  if (flags.has('r')) list.reverse()
  return list
}

function formatEntries(entries, flags) {
  if (!entries.length) return []
  if (!flags.has('l')) {
    if (flags.has('1')) return entries.map((e) => [seg(e.name, clsOf(e.node))])
    const line = []
    entries.forEach((e, i) => {
      if (i) line.push(seg('  '))
      line.push(seg(e.name, clsOf(e.node)))
    })
    return [line]
  }
  const hum = flags.has('h')
  const rows = entries.map((entry) => ({
    perms: (entry.node.type === 'dir' ? 'd' : '-') + entry.node.mode,
    links: String(
      entry.node.type === 'dir'
        ? 2 + Object.values(entry.node.children).filter((c) => c.type === 'dir').length
        : 1
    ),
    owner: entry.node.owner,
    group: entry.node.group,
    size: hum ? human(entry.node.size) : String(entry.node.size),
    date: fmtDate(entry.node.mtime),
    entry,
  }))
  const w = (k) => Math.max(...rows.map((r) => r[k].length))
  const [lw, ow, gw, sw] = [w('links'), w('owner'), w('group'), w('size')]
  return rows.map((r) => [
    seg(`${r.perms} ${r.links.padStart(lw)} ${r.owner.padEnd(ow)} ${r.group.padEnd(gw)} ${r.size.padStart(sw)} ${r.date} `),
    seg(r.entry.name, clsOf(r.entry.node)),
  ])
}

function totalLine(entries, flags) {
  const blocks = entries.reduce((sum, e) => sum + (e.node.size === 0 ? 0 : Math.max(4, Math.ceil(e.node.size / 4096) * 4)), 0)
  return `total ${flags.has('h') ? human(blocks * 1024) : blocks}`
}

function listDir(sh, out, label, abs, node, flags, header) {
  if (node.deny) {
    out.push(`ls: cannot open directory '${label}': Permission denied`)
    return
  }
  if (header && out.length) out.push('')
  if (header) out.push(`${label}:`)
  const entries = collect(sh, node, abs, flags)
  if (flags.has('l')) out.push(totalLine(entries, flags))
  out.push(...formatEntries(entries, flags))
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

function walk(node, prefix, depth, maxDepth, all, out, counts) {
  const names = Object.keys(node.children)
    .filter((n) => all || !n.startsWith('.'))
    .sort(cmpName)
  names.forEach((name, i) => {
    const last = i === names.length - 1
    const child = node.children[name]
    out.push([seg(prefix + (last ? '└── ' : '├── ')), seg(name, clsOf(child))])
    if (child.type === 'dir') {
      counts.dirs++
      if (!maxDepth || depth < maxDepth) {
        walk(child, prefix + (last ? '    ' : '│   '), depth + 1, maxDepth, all, out, counts)
      }
    } else {
      counts.files++
    }
  })
}

/* ---------- commands ---------- */

const commands = {
  pwd: (sh) => ({ out: [sh.cwd] }),

  cd: (sh, a) => {
    if (a.length > 1) return { out: ['bash: cd: too many arguments'] }
    let target = a[0] ?? '~'
    let print = false
    if (target === '-') {
      target = sh.prev
      print = true
    }
    const abs = resolve(sh.cwd, target)
    const node = getNode(sh.fs, abs)
    if (!node) return { out: [`bash: cd: ${a[0]}: No such file or directory`] }
    if (node.type !== 'dir') return { out: [`bash: cd: ${a[0]}: Not a directory`] }
    if (node.deny) return { out: [`bash: cd: ${a[0]}: Permission denied`] }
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
      const node = getNode(sh.fs, abs)
      if (!node) out.push(`ls: cannot access '${p}': No such file or directory`)
      else if (node.type === 'file') files.push({ name: p, node })
      else dirs.push({ label: p, abs, node })
    }
    files.sort(sorter(flags))
    out.push(...formatEntries(files, flags))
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
    const node = getNode(sh.fs, resolve(sh.cwd, path))
    const out = [[seg(path, 'dir')]]
    const counts = { dirs: 0, files: 0 }
    if (!node || node.type !== 'dir') {
      out[0] = [seg(`${path} [error opening dir]`)]
    } else if (node.deny) {
      out[0] = [seg(`${path} [error opening dir]`)]
    } else {
      walk(node, '', 1, depth, all, out, counts)
    }
    out.push('', `${plural(counts.dirs, 'directory', 'directories')}, ${plural(counts.files, 'file', 'files')}`)
    return { out }
  },

  cat: (sh, args) => {
    if (!args.length) return { out: ['cat: give it a file name, for example: cat notes.txt'] }
    const out = []
    for (const a of args) {
      const node = getNode(sh.fs, resolve(sh.cwd, a))
      if (!node) out.push(`cat: ${a}: No such file or directory`)
      else if (node.type === 'dir') out.push(`cat: ${a}: Is a directory`)
      else if (node.binary) out.push(`cat: ${a}: binary file (contents not shown here)`)
      else if (node.content !== '') out.push(...node.content.replace(/\n$/, '').split('\n'))
    }
    return { out }
  },

  echo: (sh, args) => ({ out: [args.join(' ')] }),
  whoami: () => ({ out: ['dev'] }),
  hostname: () => ({ out: ['linux'] }),
  id: () => ({ out: ['uid=1000(dev) gid=1000(dev) groups=1000(dev),27(sudo)'] }),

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

  help: () => ({
    out: [
      'Commands available in this practice shell:',
      '  pwd  cd  ls  tree  cat  echo  whoami  hostname  id  uname  clear  man  help',
      '',
      'Try:  man ls   or   ls --help',
    ],
  }),
}

/* ---------- the shell ---------- */

export function createShell(fs = createFs()) {
  const sh = { fs, cwd: HOME, prev: HOME, count: 0 }

  sh.env = () => ({
    HOME,
    USER: 'dev',
    PWD: sh.cwd,
    SHELL: '/bin/bash',
    HOSTNAME: 'linux',
    PATH: '/usr/local/bin:/usr/bin:/bin',
  })

  sh.exec = (line) => {
    const trimmed = line.trim()
    if (!trimmed) return { out: [] }
    sh.count++
    const tk = tokenize(trimmed, sh.env())
    if (tk.error) return { out: [`bash: ${tk.error}`] }
    if (tk.tokens.some((t) => !t.quoted && OPERATORS.includes(t.text))) {
      return { out: ['This practice shell does not support pipes, redirects or chaining yet. They arrive in a later lesson.'] }
    }
    const args = tk.tokens.flatMap((t) =>
      !t.quoted && /[*?]/.test(t.text) ? globExpand(t.text, sh.cwd, sh.fs) : [t.text]
    )
    const [cmd, ...rest] = args
    const fn = commands[cmd]
    if (!fn) return { out: [`bash: ${cmd}: command not found`] }
    if (rest.includes('--help') && docs[cmd] && cmd !== 'echo') return { out: helpText(cmd) }
    return fn(sh, rest)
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

// Replays every command of steps 0..upto in a fresh shell (used by Watch mode)
export function simulate(steps, upto) {
  const sh = createShell()
  const lines = []
  let startCwd = sh.cwd
  steps.slice(0, upto + 1).forEach((s, i) => {
    if (i === upto) startCwd = sh.cwd
    ;(s.terminal || []).forEach((t, j) => {
      const cwd = toDisplay(sh.cwd)
      const res = sh.exec(t.cmd)
      if (res.clear) lines.length = 0
      else lines.push({ cwd, cmd: t.cmd, out: res.out, stepIndex: i, j, cwdAfter: sh.cwd })
    })
  })
  return { lines, cwd: sh.cwd, fs: sh.fs, startCwd }
}