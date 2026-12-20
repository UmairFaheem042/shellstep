// Commands that search: grep (text inside files), find (files by name/type/size/age),
// locate (a fast name index), which and whereis (where a command lives).
// shell.js merges `searchCommands` and `searchDocs` into its own tables.

import { cmpName, getNode, normalize, resolve } from './fs'
import { parseFlags } from './fileops'
import { canRead } from './util'

const err = (...lines) => ({ out: lines, fail: true })
const absOf = (sh, p) => resolve(sh.cwd, p)
const linesOf = (node) => (node.content === '' ? [] : node.content.replace(/\n$/, '').split('\n'))

/* ---------- docs for --help and man ---------- */

export const searchDocs = {
  grep: {
    short: 'search text with a pattern',
    synopsis: 'grep [OPTION]... PATTERN [FILE]...',
    desc: 'Print the lines of each FILE that match PATTERN. With no FILE, read standard input.',
    options: [
      ['-i', 'ignore uppercase/lowercase while matching'],
      ['-n', 'show the line number before each match'],
      ['-r', 'search every file under a directory, recursively'],
      ['-v', 'print lines that do NOT match (invert)'],
      ['-c', 'print only a count of matching lines'],
      ['-l', 'print only the names of files that match'],
      ['-E', 'extended regex: +, ?, |, ( ) and { } become special'],
    ],
  },
  find: {
    short: 'search for files by name, type, size or age',
    synopsis: 'find [PATH]... [-name PATTERN] [-type f|d|l] [-size [+-]N[kMG]] [-mtime [+-]N]',
    desc: 'Walk PATH (the current directory by default) and print every entry that matches every given test.',
    options: [
      ['-name P', 'match the file name (not the path); * and ? work like in the shell'],
      ['-type T', 'f a regular file, d a directory, l a symbolic link'],
      ['-size S', 'a number plus k, M or G, e.g. +500k is bigger, -1M is smaller'],
      ['-mtime N', 'modified N days ago; +N is older than that, -N is more recent'],
    ],
  },
  locate: {
    short: 'search an index of every file name on the system',
    synopsis: 'locate [-i] PATTERN',
    desc: 'Print every path that contains PATTERN anywhere. A real system keeps a prebuilt database (built by updatedb); this practice shell searches the live filesystem instead.',
    options: [['-i', 'ignore uppercase/lowercase while matching']],
  },
  which: {
    short: 'show which program a command name would run',
    synopsis: 'which COMMAND...',
    desc: 'Search PATH, in the order it is listed, and print the first matching program for each COMMAND.',
    options: [],
  },
  whereis: {
    short: 'locate a command and its manual page',
    synopsis: 'whereis [-b] [-m] COMMAND...',
    desc: 'Print the binary and manual page locations for each COMMAND. Looks in a fixed set of standard folders, not PATH.',
    options: [['-b', 'binary location only'], ['-m', 'manual page only']],
  },
}

/* ---------- grep ---------- */

// without -E, +, ?, |, ( ) and { } are literal (basic regex); -E makes them special (extended regex)
function compileGrepPattern(pattern, flags) {
  const p = flags.has('E') ? pattern : pattern.replace(/[+?|(){}]/g, '\\$&')
  try {
    return new RegExp(p, flags.has('i') ? 'i' : '')
  } catch {
    return null
  }
}

// walks a directory, collecting { label, node } for every regular file below it
function collectGrepFiles(sh, abs, label, out) {
  const node = getNode(sh.fs, abs, false)
  if (!node) return
  if (node.type === 'dir') {
    if (!canRead(node)) {
      out.push({ label, denied: true })
      return
    }
    for (const name of Object.keys(node.children).sort(cmpName)) {
      collectGrepFiles(sh, normalize(abs + '/' + name), label.endsWith('/') ? label + name : label + '/' + name, out)
    }
  } else if (node.type === 'file') {
    out.push(canRead(node) ? { label, node } : { label, denied: true })
  }
}

export const grep = (sh, args, stdin) => {
  const p = parseFlags('grep', args, 'inrvclE', {
    '--ignore-case': 'i',
    '--line-number': 'n',
    '--recursive': 'r',
    '--invert-match': 'v',
    '--count': 'c',
    '--files-with-matches': 'l',
    '--extended-regexp': 'E',
  })
  if (p.error) return err(...p.error)
  if (!p.rest.length) return err('grep: missing pattern', "Try 'grep --help' for more information.")
  const [pattern, ...files] = p.rest
  const re = compileGrepPattern(pattern, p.flags)
  if (!re) return err(`grep: invalid pattern: ${pattern}`)
  const invert = p.flags.has('v')

  let fileList
  let hadError = false
  if (!files.length) {
    if (stdin === null) return err('grep: give it a file name, for example: grep pattern notes.txt')
    fileList = [{ label: null, lines: stdin }]
  } else {
    fileList = []
    for (const a of files) {
      const abs = absOf(sh, a)
      const node = getNode(sh.fs, abs, false)
      if (!node) {
        fileList.push({ label: a, lines: null, error: `grep: ${a}: No such file or directory` })
        hadError = true
        continue
      }
      if (node.type === 'dir') {
        if (!p.flags.has('r')) {
          fileList.push({ label: a, lines: null, error: `grep: ${a}: Is a directory` })
          hadError = true
          continue
        }
        const collected = []
        collectGrepFiles(sh, abs, a.replace(/\/+$/, '') || a, collected)
        collected.forEach((c) => {
          if (c.denied) {
            fileList.push({ label: c.label, lines: null, error: `grep: ${c.label}: Permission denied` })
            hadError = true
          } else fileList.push({ label: c.label, lines: linesOf(c.node) })
        })
      } else if (!canRead(node)) {
        fileList.push({ label: a, lines: null, error: `grep: ${a}: Permission denied` })
        hadError = true
      } else {
        fileList.push({ label: a, lines: linesOf(node) })
      }
    }
  }

  const multi = p.flags.has('r') || fileList.length > 1
  const out = []
  let anySelected = false
  for (const f of fileList) {
    if (f.error) {
      out.push(f.error)
      continue
    }
    const shown = f.label ?? '(standard input)'
    const selected = []
    f.lines.forEach((line, i) => {
      if (re.test(line) !== invert) selected.push({ n: i + 1, line })
    })
    if (selected.length) anySelected = true
    if (p.flags.has('l')) {
      if (selected.length) out.push(shown)
    } else if (p.flags.has('c')) {
      out.push(multi ? `${shown}:${selected.length}` : String(selected.length))
    } else {
      selected.forEach(({ n, line }) => {
        const prefix = (multi ? shown + ':' : '') + (p.flags.has('n') ? n + ':' : '')
        out.push(prefix + line)
      })
    }
  }
  return { out, fail: hadError || !anySelected }
}

/* ---------- find ---------- */

function typeCharOf(node) {
  return node.type === 'dir' ? 'd' : node.type === 'link' ? 'l' : 'f'
}

function nameToRegex(pattern) {
  return new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$')
}

function parseSpec(v, units) {
  const m = new RegExp(`^([+-]?)(\\d+)(${units})?$`).exec(v)
  if (!m) return null
  const mult = units ? { '': 1, k: 1024, M: 1024 * 1024, G: 1024 * 1024 * 1024 }[m[3] || ''] : 1
  return { op: m[1] || '=', n: parseInt(m[2], 10) * mult }
}

function matchesSpec(spec, value) {
  if (spec.op === '+') return value > spec.n
  if (spec.op === '-') return value < spec.n
  return value === spec.n
}

// the fixed reference "today" the whole practice shell's sample data is dated around
const REF_DATE = new Date('2026-12-14T23:59:59')
function daysAgo(mtime) {
  const d = new Date(mtime.split(' ')[0] + 'T00:00:00')
  return Math.floor((REF_DATE - d) / 86400000)
}

export const find = (sh, args) => {
  const paths = []
  let i = 0
  while (i < args.length && !args[i].startsWith('-')) {
    paths.push(args[i])
    i++
  }
  if (!paths.length) paths.push('.')

  const pred = {}
  for (; i < args.length; i++) {
    const a = args[i]
    if (a === '-name') {
      const v = args[++i]
      if (v === undefined) return err("find: missing argument to `-name'")
      pred.name = nameToRegex(v)
    } else if (a === '-type') {
      const v = args[++i]
      if (v === undefined) return err("find: missing argument to `-type'")
      if (!'fdl'.includes(v) || v.length !== 1) return err(`find: Unknown argument to -type: ${v}`, 'Valid types are f (file), d (directory) and l (symlink)')
      pred.type = v
    } else if (a === '-size') {
      const v = args[++i]
      if (v === undefined) return err("find: missing argument to `-size'")
      const spec = parseSpec(v, '[kMG]')
      if (!spec) return err(`find: invalid argument '${v}' to '-size'`, 'sizes in this practice shell use a number plus k, M or G, e.g. +500k')
      pred.size = spec
    } else if (a === '-mtime') {
      const v = args[++i]
      if (v === undefined) return err("find: missing argument to `-mtime'")
      const spec = parseSpec(v, '')
      if (!spec) return err(`find: invalid argument '${v}' to '-mtime'`)
      pred.mtime = spec
    } else {
      return err(`find: unknown predicate '${a}'`, 'this practice shell supports -name, -type, -size and -mtime')
    }
  }

  const matches = (node, label) => {
    if (pred.name && !pred.name.test(label.slice(label.lastIndexOf('/') + 1))) return false
    if (pred.type && typeCharOf(node) !== pred.type) return false
    if (pred.size && !matchesSpec(pred.size, node.size)) return false
    if (pred.mtime && !matchesSpec(pred.mtime, daysAgo(node.mtime))) return false
    return true
  }

  const out = []
  let hadError = false
  const walk = (node, abs, label) => {
    if (matches(node, label)) out.push(label)
    if (node.type !== 'dir') return
    if (!canRead(node)) {
      out.push(`find: '${label}': Permission denied`)
      hadError = true
      return
    }
    for (const name of Object.keys(node.children).sort(cmpName)) {
      walk(node.children[name], normalize(abs + '/' + name), label.endsWith('/') ? label + name : label + '/' + name)
    }
  }
  for (const p of paths) {
    const abs = absOf(sh, p)
    const node = getNode(sh.fs, abs, false)
    if (!node) {
      out.push(`find: '${p}': No such file or directory`)
      hadError = true
      continue
    }
    walk(node, abs, p.replace(/\/+$/, '') || p)
  }
  return { out, fail: hadError }
}

/* ---------- locate ---------- */

export const locate = (sh, args) => {
  const p = parseFlags('locate', args, 'i', { '--ignore-case': 'i' })
  if (p.error) return err(...p.error)
  if (!p.rest.length) return err('locate: no pattern to search for specified')
  const needle = p.flags.has('i') ? p.rest[0].toLowerCase() : p.rest[0]
  const out = []
  const walk = (node, path) => {
    const hay = p.flags.has('i') ? path.toLowerCase() : path
    if (hay.includes(needle)) out.push(path)
    if (node.type === 'dir') {
      for (const name of Object.keys(node.children).sort(cmpName)) {
        walk(node.children[name], (path === '/' ? '' : path) + '/' + name)
      }
    }
  }
  walk(sh.fs, '/')
  return { out, fail: !out.length }
}

/* ---------- which / whereis ---------- */

export const which = (sh, args) => {
  if (!args.length) return { out: [] }
  const dirs = sh.env().PATH.split(':')
  const out = []
  let allFound = true
  for (const cmd of args) {
    const hit = dirs.map((d) => d + '/' + cmd).find((abs) => getNode(sh.fs, abs, false)?.type === 'file')
    if (hit) out.push(hit)
    else {
      out.push(`which: no ${cmd} in (${sh.env().PATH})`)
      allFound = false
    }
  }
  return { out, fail: !allFound }
}

export const whereis = (sh, args) => {
  const p = parseFlags('whereis', args, 'bm')
  if (p.error) return err(...p.error)
  if (!p.rest.length) return err('whereis: missing operand')
  const dirs = sh.env().PATH.split(':')
  const out = []
  for (const cmd of p.rest) {
    const parts = [cmd + ':']
    if (!p.flags.has('m')) {
      const hit = dirs.map((d) => d + '/' + cmd).find((abs) => getNode(sh.fs, abs, false)?.type === 'file')
      if (hit) parts.push(hit)
    }
    if (!p.flags.has('b')) {
      const manAbs = '/usr/share/man/man1/' + cmd + '.1.gz'
      if (getNode(sh.fs, manAbs, false)) parts.push(manAbs)
    }
    out.push(parts.join(' '))
  }
  return { out }
}

export const searchCommands = { grep, find, locate, which, whereis }
