// Commands that edit and reshape text: nano/vim (simulated), uniq, cut, tr, sed, awk, diff.
// shell.js merges `textCommands` and `textDocs` into its own tables.

import { getNode, resolve } from './fs'
import { parseFlags } from './fileops'
import { canRead } from './util'

const err = (...lines) => ({ out: lines, fail: true })
const absOf = (sh, p) => resolve(sh.cwd, p)
const linesOf = (node) => (node.content === '' ? [] : node.content.replace(/\n$/, '').split('\n'))

/* ---------- docs for --help and man ---------- */

export const textDocs = {
  nano: {
    short: 'a simple screen editor',
    synopsis: 'nano FILE',
    desc: 'Open FILE in a full-screen text editor. This practice shell only shows what the screen would look like; typing and saving are not simulated here. Edit with redirection instead, for example: echo "text" >> FILE.',
    options: [],
  },
  vim: {
    short: 'a modal screen editor',
    synopsis: 'vim FILE',
    desc: 'Open FILE in a full-screen, modal text editor. This practice shell only shows what the screen would look like; typing and saving are not simulated here. Edit with redirection instead, for example: echo "text" >> FILE.',
    options: [],
  },
  uniq: {
    short: 'remove adjacent duplicate lines',
    synopsis: 'uniq [-cdu] [FILE]',
    desc: 'Collapse runs of matching adjacent lines of FILE, or of standard input if none is given, into one. Sort first if the duplicates are not already next to each other.',
    options: [
      ['-c', 'show how many times each line repeated'],
      ['-d', 'print only lines that were repeated'],
      ['-u', 'print only lines that were not repeated'],
    ],
  },
  cut: {
    short: 'pull out columns of text',
    synopsis: 'cut -f LIST -d DELIM [FILE]  or  cut -c LIST [FILE]',
    desc: 'Print selected fields (-f, split on DELIM, a tab by default) or characters (-c) from each line of FILE, or of standard input if none is given. LIST is a comma-separated list of numbers or ranges, like 1,3 or 2-4.',
    options: [
      ['-f LIST', 'which fields to keep'],
      ['-d CHAR', 'the delimiter between fields (default: tab)'],
      ['-c LIST', 'which characters to keep, instead of fields'],
    ],
  },
  tr: {
    short: 'translate or delete characters',
    synopsis: 'tr SET1 SET2   or   tr -d SET1',
    desc: 'Read standard input and replace every character in SET1 with the character in the same position of SET2, or delete it with -d. Ranges like a-z are allowed. tr never reads a file directly: pipe or redirect one in.',
    options: [['-d', 'delete characters in SET1 instead of translating them']],
  },
  sed: {
    short: 'stream editor: find and change lines of text',
    synopsis: "sed [-n] 'SCRIPT' [FILE]",
    desc: "Run SCRIPT on each line of FILE, or of standard input if none is given, and print the result. s/PATTERN/REPLACEMENT/ substitutes text (add g to replace every match on the line), d deletes matching lines, p prints matching lines. Put a line number, /PATTERN/ or $ (the last line) before the command to limit it to one line.",
    options: [['-n', 'do not print every line automatically; only print what p asks for']],
  },
  awk: {
    short: 'pick out and print fields from text',
    synopsis: "awk [-F SEP] 'PROGRAM' [FILE]",
    desc: "Split each line of FILE (or standard input) into fields on SEP (any run of spaces by default) and run PROGRAM on it. $1, $2, ... are fields, $0 is the whole line, NF is the field count. A program can be just { print ... } for every line, or /PATTERN/ { print ... } to act only on matching lines.",
    options: [['-F SEP', 'the field separator (default: any run of spaces)']],
  },
  diff: {
    short: 'compare two files line by line',
    synopsis: 'diff [-q] FILE1 FILE2',
    desc: 'Print the lines that differ between FILE1 and FILE2. < marks a line only in FILE1, > marks a line only in FILE2, and a block of both with --- between means those lines changed.',
    options: [['-q', 'only say whether the files differ, not how']],
  },
}

/* ---------- nano / vim (simulated: show the screen, do not edit) ---------- */

function editorScreen(cmd, sh, args) {
  if (!args.length) return err(`${cmd}: give it a file name, for example: ${cmd} notes.txt`)
  const a = args[0]
  const node = getNode(sh.fs, absOf(sh, a))
  const note = `(practice shell: ${cmd} opens a full-screen editor. Typing and saving are not simulated here — edit with redirection instead, for example: echo "text" >> ${a})`
  if (node && node.type === 'dir') return err(`${cmd}: "${a}" is a directory`)
  if (node && node.binary) return err(`${cmd}: ${a}: binary file, cannot edit as text`)
  const lines = node ? linesOf(node) : []
  const out = []
  if (cmd === 'nano') {
    out.push(`  GNU nano                  ${a}`, '')
    if (!node) out.push('[ New File ]', '')
    else out.push(...lines, '')
    out.push('^G Help  ^O Write Out  ^W Where Is  ^K Cut text  ^X Exit')
  } else {
    out.push(...lines)
    const blanks = Math.max(0, 6 - lines.length)
    for (let i = 0; i < blanks; i++) out.push('~')
    out.push('')
    out.push(node ? `"${a}" ${lines.length}L` : `"${a}" [New File]`)
  }
  out.push(note)
  return { out }
}

export const nano = (sh, args) => editorScreen('nano', sh, args)
export const vim = (sh, args) => editorScreen('vim', sh, args)

/* ---------- uniq ---------- */

export const uniq = (sh, args, stdin) => {
  const p = parseFlags('uniq', args, 'cdu', { '--count': 'c', '--repeated': 'd', '--unique': 'u' })
  if (p.error) return err(...p.error)
  if (p.rest.length > 1) return err(`uniq: extra operand '${p.rest[1]}'`)
  let lines
  if (p.rest.length) {
    const node = getNode(sh.fs, absOf(sh, p.rest[0]))
    if (!node) return err(`uniq: cannot open '${p.rest[0]}' for reading: No such file or directory`)
    if (node.type === 'dir') return err(`uniq: error reading '${p.rest[0]}': Is a directory`)
    if (!canRead(node)) return err(`uniq: ${p.rest[0]}: Permission denied`)
    lines = linesOf(node)
  } else if (stdin !== null) {
    lines = stdin
  } else {
    return err('uniq: give it a file name, for example: uniq notes.txt')
  }
  const groups = []
  for (const line of lines) {
    const last = groups[groups.length - 1]
    if (last && last.line === line) last.count++
    else groups.push({ line, count: 1 })
  }
  let selected = groups
  if (p.flags.has('d')) selected = selected.filter((g) => g.count > 1)
  else if (p.flags.has('u')) selected = selected.filter((g) => g.count === 1)
  return { out: selected.map((g) => (p.flags.has('c') ? `${String(g.count).padStart(7)} ${g.line}` : g.line)) }
}

/* ---------- cut ---------- */

function parseCutList(spec) {
  const ranges = []
  for (const part of spec.split(',')) {
    let m
    if ((m = /^(\d+)$/.exec(part))) ranges.push([+m[1], +m[1]])
    else if ((m = /^(\d+)-(\d+)$/.exec(part))) ranges.push([+m[1], +m[2]])
    else if ((m = /^-(\d+)$/.exec(part))) ranges.push([1, +m[1]])
    else if ((m = /^(\d+)-$/.exec(part))) ranges.push([+m[1], Infinity])
    else return null
  }
  return ranges
}
const inRanges = (ranges, n) => ranges.some(([a, b]) => n >= a && n <= b)

export const cut = (sh, args, stdin) => {
  let delim = '\t'
  let fieldSpec = null
  let charSpec = null
  const files = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '-d') delim = args[++i]
    else if (/^-d./.test(a)) delim = a.slice(2)
    else if (a.startsWith('--delimiter=')) delim = a.slice(12)
    else if (a === '-f') fieldSpec = args[++i]
    else if (/^-f./.test(a)) fieldSpec = a.slice(2)
    else if (a.startsWith('--fields=')) fieldSpec = a.slice(9)
    else if (a === '-c') charSpec = args[++i]
    else if (/^-c./.test(a)) charSpec = a.slice(2)
    else if (a.startsWith('--characters=')) charSpec = a.slice(13)
    else if (a.startsWith('-') && a.length > 1) return err(`cut: invalid option -- '${a.replace(/^-+/, '')}'`)
    else files.push(a)
  }
  if (delim === undefined) return err("cut: option requires an argument -- 'd'")
  if (!fieldSpec && !charSpec) return err('cut: you must specify a list of fields (-f) or characters (-c)')
  if (fieldSpec && charSpec) return err('cut: only one of -f or -c may be given')
  const ranges = parseCutList(fieldSpec ?? charSpec)
  if (!ranges) return err(`cut: invalid ${fieldSpec ? 'field' : 'character'} list: ${fieldSpec ?? charSpec}`)

  let lines
  if (files.length) {
    lines = []
    for (const a of files) {
      const node = getNode(sh.fs, absOf(sh, a))
      if (!node) return err(`cut: ${a}: No such file or directory`)
      if (node.type === 'dir') return err(`cut: ${a}: Is a directory`)
      if (!canRead(node)) return err(`cut: ${a}: Permission denied`)
      lines.push(...linesOf(node))
    }
  } else if (stdin !== null) {
    lines = stdin
  } else {
    return err('cut: give it a file name, for example: cut -d, -f1 notes.txt')
  }

  const out = lines.map((line) => {
    if (fieldSpec) {
      if (!line.includes(delim)) return line
      const parts = line.split(delim)
      return parts.filter((_, i) => inRanges(ranges, i + 1)).join(delim)
    }
    let picked = ''
    for (let i = 0; i < line.length; i++) if (inRanges(ranges, i + 1)) picked += line[i]
    return picked
  })
  return { out }
}

/* ---------- tr ---------- */

function expandSet(set) {
  const out = []
  for (let i = 0; i < set.length; i++) {
    if (set[i + 1] === '-' && i + 2 < set.length) {
      const start = set.charCodeAt(i)
      const end = set.charCodeAt(i + 2)
      for (let c = start; c <= end; c++) out.push(String.fromCharCode(c))
      i += 2
    } else {
      out.push(set[i])
    }
  }
  return out
}

export const tr = (sh, args, stdin) => {
  const p = parseFlags('tr', args, 'd', { '--delete': 'd' })
  if (p.error) return err(...p.error)
  if (stdin === null) return err('tr: this practice shell only reads tr from a pipe or redirect, for example: cat notes.txt | tr a-z A-Z')
  if (p.flags.has('d')) {
    if (p.rest.length !== 1) return err('tr: give it one set of characters to delete, for example: tr -d 0-9')
    const drop = new Set(expandSet(p.rest[0]))
    return { out: stdin.map((line) => [...line].filter((ch) => !drop.has(ch)).join('')) }
  }
  if (p.rest.length !== 2) return err('tr: give it SET1 and SET2, for example: tr a-z A-Z (or -d SET1 to delete)')
  const set1 = expandSet(p.rest[0])
  const set2 = expandSet(p.rest[1])
  if (!set2.length) return err('tr: SET2 must not be empty')
  while (set2.length < set1.length) set2.push(set2[set2.length - 1])
  const map = new Map(set1.map((ch, i) => [ch, set2[i]]))
  return { out: stdin.map((line) => [...line].map((ch) => map.get(ch) ?? ch).join('')) }
}

/* ---------- sed ---------- */

function parseSedAddr(script) {
  let m
  if ((m = /^(\d+)/.exec(script))) return { addr: { type: 'line', n: +m[1] }, rest: script.slice(m[0].length) }
  if (script[0] === '$') return { addr: { type: 'last' }, rest: script.slice(1) }
  if (script[0] === '/') {
    const end = script.indexOf('/', 1)
    if (end < 0) return null
    return { addr: { type: 'regex', re: script.slice(1, end) }, rest: script.slice(end + 1) }
  }
  return { addr: null, rest: script }
}

function parseSedScript(script) {
  const a = parseSedAddr(script)
  if (!a) return { error: 'sed: unterminated address regex' }
  const { addr, rest } = a
  if (!rest.length) return { error: 'sed: missing command (this practice shell supports s, d and p)' }
  const cmdCh = rest[0]
  if (cmdCh === 'd' || cmdCh === 'p') {
    if (rest.slice(1).trim()) return { error: `sed: unexpected characters after '${cmdCh}'` }
    return { addr, cmd: cmdCh }
  }
  if (cmdCh === 's') {
    const delim = rest[1]
    if (!delim) return { error: 'sed: unterminated s command' }
    const body = rest.slice(2)
    const segs = []
    let cur = ''
    for (let i = 0; i < body.length; i++) {
      if (body[i] === '\\' && body[i + 1] === delim) {
        cur += delim
        i++
      } else if (body[i] === delim) {
        segs.push(cur)
        cur = ''
      } else {
        cur += body[i]
      }
    }
    segs.push(cur)
    if (segs.length < 2) return { error: 'sed: unterminated s command' }
    const [pattern, replacement, flags = ''] = segs
    return { addr, cmd: 's', pattern, replacement, flags }
  }
  return { error: `sed: unknown command: '${cmdCh}' (this practice shell supports s, d and p)` }
}

function sedAddrMatches(addr, lineNo, total, lineText) {
  if (!addr) return true
  if (addr.type === 'line') return lineNo === addr.n
  if (addr.type === 'last') return lineNo === total
  if (addr.type === 'regex') {
    try {
      return new RegExp(addr.re).test(lineText)
    } catch {
      return false
    }
  }
  return false
}

export const sed = (sh, args, stdin) => {
  const p = parseFlags('sed', args, 'n', { '--quiet': 'n', '--silent': 'n' })
  if (p.error) return err(...p.error)
  if (!p.rest.length) return err('sed: no script specified')
  const [script, ...files] = p.rest
  const parsed = parseSedScript(script)
  if (parsed.error) return err(parsed.error)
  if (files.length > 1) return err('sed: this practice shell only accepts one file at a time')

  let lines
  if (files.length) {
    const node = getNode(sh.fs, absOf(sh, files[0]))
    if (!node) return err(`sed: can't read ${files[0]}: No such file or directory`)
    if (node.type === 'dir') return err(`sed: read error on ${files[0]}: Is a directory`)
    if (!canRead(node)) return err(`sed: couldn't open file ${files[0]}: Permission denied`)
    lines = linesOf(node)
  } else if (stdin !== null) {
    lines = stdin
  } else {
    return err('sed: give it a file name, for example: sed "s/foo/bar/" notes.txt')
  }

  const total = lines.length
  const out = []
  lines.forEach((line, idx) => {
    const n = idx + 1
    const match = sedAddrMatches(parsed.addr, n, total, line)
    if (parsed.cmd === 'd') {
      if (!match) out.push(line)
      return
    }
    if (parsed.cmd === 'p') {
      if (match) out.push(line)
      if (!p.flags.has('n')) out.push(line)
      return
    }
    let result = line
    if (match) {
      try {
        const re = new RegExp(parsed.pattern, parsed.flags.includes('g') ? 'g' : '')
        result = line.replace(re, parsed.replacement.replace(/\\(\d)/g, '$$$1'))
      } catch {
        // invalid pattern: leave the line unchanged
      }
    }
    if (!p.flags.has('n')) out.push(result)
  })
  return { out }
}

/* ---------- awk ---------- */

function splitFields(line, fs) {
  if (fs === undefined || fs === ' ') return line.trim() === '' ? [] : line.trim().split(/\s+/)
  if (fs.length === 1) return line.split(fs)
  try {
    return line.split(new RegExp(fs))
  } catch {
    return [line]
  }
}

function parseAwkProgram(prog) {
  const m = /^\s*(?:\/((?:\\.|[^/])*)\/)?\s*(?:\{([\s\S]*)\})?\s*$/.exec(prog)
  if (!m) return null
  if (m[1] === undefined && m[2] === undefined) return null
  return { pattern: m[1] ?? null, action: m[2] ?? null }
}

function evalAwkToken(tok, fields) {
  tok = tok.trim()
  let m
  if (tok === '$0') return fields.full
  if ((m = /^\$(\d+)$/.exec(tok))) {
    const n = +m[1]
    return n === 0 ? fields.full : (fields.arr[n - 1] ?? '')
  }
  if (tok === '$NF') return fields.arr[fields.arr.length - 1] ?? ''
  if (tok === 'NF') return String(fields.arr.length)
  if (tok === 'NR') return String(fields.nr)
  if ((m = /^"(.*)"$/.exec(tok))) return m[1]
  return tok
}

export const awk = (sh, args, stdin) => {
  let fs
  const rest = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '-F') fs = args[++i]
    else if (/^-F./.test(a)) fs = a.slice(2)
    else if (a.startsWith('-') && a.length > 1) return err(`awk: invalid option -- '${a.replace(/^-+/, '')}'`)
    else rest.push(a)
  }
  if (!rest.length) return err('awk: no program given')
  const [prog, ...files] = rest
  const parsed = parseAwkProgram(prog)
  if (!parsed) return err(`awk: syntax error in program: ${prog}`)
  if (files.length > 1) return err('awk: this practice shell only accepts one file at a time')

  const action = (parsed.action ?? 'print $0').trim()
  const am = /^print\b\s*(.*)$/.exec(action)
  if (!am) return err('awk: this practice shell only supports print actions, for example: { print $1 }')
  const exprList = am[1].trim()
  const tokens = exprList ? (exprList.includes(',') ? exprList.split(',').map((s) => s.trim()) : [exprList]) : ['$0']

  let lines
  if (files.length) {
    const node = getNode(sh.fs, absOf(sh, files[0]))
    if (!node) return err(`awk: can't open file ${files[0]}`)
    if (node.type === 'dir') return err(`awk: ${files[0]}: Is a directory`)
    if (!canRead(node)) return err(`awk: fatal: cannot open file '${files[0]}' for reading: Permission denied`)
    lines = linesOf(node)
  } else if (stdin !== null) {
    lines = stdin
  } else {
    return err("awk: give it a file name, for example: awk '{print $1}' notes.txt")
  }

  let re = null
  if (parsed.pattern) {
    try {
      re = new RegExp(parsed.pattern)
    } catch {
      return err(`awk: invalid pattern: ${parsed.pattern}`)
    }
  }

  const out = []
  lines.forEach((line, idx) => {
    if (re && !re.test(line)) return
    const fields = { arr: splitFields(line, fs), full: line, nr: idx + 1 }
    out.push(tokens.map((t) => evalAwkToken(t, fields)).join(' '))
  })
  return { out }
}

/* ---------- diff ---------- */

function computeLCS(a, b) {
  const n = a.length
  const m = b.length
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const ops = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ type: 'eq' })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'del' })
      i++
    } else {
      ops.push({ type: 'add' })
      j++
    }
  }
  while (i < n) {
    ops.push({ type: 'del' })
    i++
  }
  while (j < m) {
    ops.push({ type: 'add' })
    j++
  }
  return ops
}

function formatDiff(ops, a, b) {
  const out = []
  let aConsumed = 0
  let bConsumed = 0
  let k = 0
  while (k < ops.length) {
    if (ops[k].type === 'eq') {
      aConsumed++
      bConsumed++
      k++
      continue
    }
    const dels = []
    const adds = []
    while (k < ops.length && ops[k].type !== 'eq') {
      if (ops[k].type === 'del') dels.push(aConsumed++)
      else adds.push(bConsumed++)
      k++
    }
    const aRange = dels.length <= 1 ? String((dels[0] ?? 0) + 1) : `${dels[0] + 1},${dels[dels.length - 1] + 1}`
    const bRange = adds.length <= 1 ? String((adds[0] ?? 0) + 1) : `${adds[0] + 1},${adds[adds.length - 1] + 1}`
    if (dels.length && adds.length) {
      out.push(`${aRange}c${bRange}`)
      dels.forEach((i) => out.push(`< ${a[i]}`))
      out.push('---')
      adds.forEach((i) => out.push(`> ${b[i]}`))
    } else if (dels.length) {
      out.push(`${aRange}d${bConsumed}`)
      dels.forEach((i) => out.push(`< ${a[i]}`))
    } else {
      out.push(`${aConsumed}a${bRange}`)
      adds.forEach((i) => out.push(`> ${b[i]}`))
    }
  }
  return out
}

export const diff = (sh, args) => {
  const p = parseFlags('diff', args, 'q', { '--brief': 'q' })
  if (p.error) return err(...p.error)
  if (p.rest.length !== 2) return err('diff: you must give exactly two files to compare')
  const [f1, f2] = p.rest
  const n1 = getNode(sh.fs, absOf(sh, f1))
  const n2 = getNode(sh.fs, absOf(sh, f2))
  if (!n1) return err(`diff: ${f1}: No such file or directory`)
  if (!n2) return err(`diff: ${f2}: No such file or directory`)
  if (n1.type === 'dir' || n2.type === 'dir') return err('diff: this practice shell only compares two files, not directories')
  if (!canRead(n1)) return err(`diff: ${f1}: Permission denied`)
  if (!canRead(n2)) return err(`diff: ${f2}: Permission denied`)
  if (n1 === n2) return { out: [] }
  const a = linesOf(n1)
  const b = linesOf(n2)
  const ops = computeLCS(a, b)
  const same = ops.every((o) => o.type === 'eq')
  if (same) return { out: [] }
  if (p.flags.has('q')) return { out: [`Files ${f1} and ${f2} differ`], fail: true }
  return { out: formatDiff(ops, a, b), fail: true }
}

export const textCommands = { nano, vim, uniq, cut, tr, sed, awk, diff }
