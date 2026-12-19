// Everything the Watch-mode animation needs to know about a command line.

export const CMD_HINT = {
  pwd: 'print working directory',
  cd: 'change directory',
  ls: 'list directory contents',
  tree: 'draw a directory tree',
  cat: 'print a file',
  echo: 'print text',
  whoami: 'show the current user',
  hostname: 'show the machine name',
  id: 'show user and group ids',
  uname: 'show system information',
  clear: 'clear the screen',
  man: 'open the manual',
  help: 'list practice commands',
  less: 'page through a file',
  head: 'show the first lines',
  tail: 'show the last lines',
  wc: 'count lines, words, bytes',
  file: 'detect the file type',
  stat: 'show file details',
  touch: 'create an empty file',
  mkdir: 'make a directory',
  rmdir: 'remove an empty directory',
  cp: 'copy files',
  mv: 'move or rename',
  rm: 'remove files',
  ln: 'make a link',
  readlink: 'show where a link points',
  tar: 'bundle files together',
  gzip: 'compress a file',
  gunzip: 'decompress a file',
  zip: 'make a zip archive',
  unzip: 'open a zip archive',
  sudo: 'run as the administrator',
  sort: 'sort lines of text',
  grep: 'search text with a pattern',
  find: 'search for files by name, type, size or age',
  locate: 'search a name index of the whole system',
  which: 'show which program a command runs',
  whereis: "show a command's binary and manual page",
  nano: 'edit a file in a simple screen editor',
  vim: 'edit a file in a modal screen editor',
  uniq: 'collapse adjacent duplicate lines',
  cut: 'pull out columns of text',
  tr: 'translate or delete characters',
  sed: 'find and change lines of text',
  awk: 'pick out and print fields',
  diff: 'compare two files line by line',
}

const BUILTIN = new Set(['cd', 'pwd', 'echo', 'help', 'clear'])
export const NODE_IDS = ['terminal', 'shell', 'kernel', 'fs']

const FLAG_HINT = {
  ls: { a: 'all files', A: 'almost all', l: 'long format', h: 'human sizes', R: 'recursive', r: 'reverse', t: 'newest first', S: 'largest first', 1: 'one per line', i: 'inode numbers', d: 'the folder itself' },
  uname: { a: 'everything', r: 'kernel release', s: 'kernel name', m: 'hardware', n: 'host name' },
  tree: { a: 'all files' },
  pwd: { P: 'physical path' },
  echo: { e: 'process \\n', n: 'no newline' },
  cat: { n: 'number the lines' },
  head: { n: 'number of lines' },
  tail: { n: 'number of lines', f: 'follow new lines' },
  wc: { l: 'lines', w: 'words', c: 'bytes', m: 'characters' },
  touch: { c: 'do not create' },
  mkdir: { p: 'make parents', v: 'verbose' },
  cp: { r: 'recursive', R: 'recursive', v: 'verbose', n: 'never overwrite', a: 'archive mode' },
  mv: { v: 'verbose', n: 'never overwrite' },
  rm: { r: 'recursive', R: 'recursive', f: 'force', v: 'verbose', d: 'empty directories' },
  ln: { s: 'symbolic link', f: 'force', v: 'verbose' },
  readlink: { f: 'full real path' },
  tar: { c: 'create', x: 'extract', t: 'list', v: 'verbose', z: 'gzip', f: 'archive file', C: 'change directory' },
  gzip: { k: 'keep original', d: 'decompress', v: 'verbose', f: 'force' },
  gunzip: { k: 'keep original', v: 'verbose' },
  zip: { r: 'recurse into folders' },
  unzip: { l: 'list only', o: 'overwrite', d: 'destination' },
  grep: { i: 'ignore case', n: 'line numbers', r: 'recursive', v: 'invert match', c: 'count only', l: 'names only', E: 'extended regex' },
  whereis: { b: 'binary only', m: 'manual only' },
  sort: { r: 'reverse', n: 'numeric sort', u: 'drop duplicates' },
  uniq: { c: 'show counts', d: 'repeated only', u: 'non-repeated only' },
  sed: { n: 'no auto-print' },
  cut: { d: 'the delimiter', f: 'which fields', c: 'which characters' },
  diff: { q: 'just say if they differ' },
}

const FIND_PRED_HINT = {
  '-name': 'match the file name',
  '-type': 'f file, d directory, l symlink',
  '-size': 'match the size',
  '-mtime': 'match how many days old',
}

const KERNEL_TEXT = {
  ls: 'asks the kernel to open the directory',
  tree: 'asks the kernel to walk the directories',
  cat: 'asks the kernel to open and read the file',
  man: 'asks the kernel to open the manual page',
  uname: 'asks the kernel for its name and version',
  whoami: 'asks the kernel which user owns this process',
  id: 'asks the kernel for your user and group ids',
  hostname: 'asks the kernel for the machine name',
  cd: "asks the kernel to change this process's directory",
  less: 'asks the kernel to open and read the file',
  head: 'asks the kernel to open the file and read the start',
  tail: 'asks the kernel to open the file and read the end',
  wc: 'asks the kernel to read the whole file',
  sort: 'asks the kernel to read the input',
  file: 'asks the kernel to open the file and look at its first bytes',
  stat: 'asks the kernel for the metadata of the file',
  touch: 'asks the kernel to create the file or update its time',
  mkdir: 'asks the kernel to create a directory',
  rmdir: 'asks the kernel to remove the directory',
  cp: 'asks the kernel to read the source and write a new file',
  mv: 'asks the kernel to rename the entry',
  rm: 'asks the kernel to unlink the file',
  ln: 'asks the kernel to create a link',
  readlink: 'asks the kernel what the link contains',
  tar: 'asks the kernel to read files and write the archive',
  gzip: 'asks the kernel to read the file and write the compressed one',
  gunzip: 'asks the kernel to read the .gz file and write the original',
  zip: 'asks the kernel to read files and write the zip archive',
  unzip: 'asks the kernel to read the archive and create files',
  grep: 'asks the kernel to open and read each file',
  find: 'asks the kernel to list each directory it walks through',
  locate: 'in real life this reads a prebuilt index instead of asking the kernel to walk the disk',
  which: 'asks the kernel to check each folder in PATH',
  whereis: 'asks the kernel to check a fixed set of standard folders',
  nano: 'asks the kernel to open the file',
  vim: 'asks the kernel to open the file',
  uniq: 'asks the kernel to read the input',
  cut: 'asks the kernel to read the input',
  tr: 'reads only from standard input, never the kernel’s files directly',
  sed: 'asks the kernel to open and read the file',
  awk: 'asks the kernel to open and read the file',
  diff: 'asks the kernel to open and read both files',
}

const FS_TEXT = {
  ls: 'the directory entries are read from disk',
  tree: 'every folder below is read from disk',
  cat: 'the file contents come back from disk',
  man: 'the manual text is read from /usr/share/man',
  less: 'the file contents come back from disk',
  head: 'only the first lines are read from disk',
  tail: 'the end of the file is read from disk',
  wc: 'the whole file is read from disk and counted',
  sort: 'the lines are read, put in order and printed',
  file: 'the first bytes of the file are read from disk',
  stat: 'the inode (the file record) is read from disk',
  touch: 'a new empty file appears on disk',
  mkdir: 'a new directory appears on disk',
  rmdir: 'the empty directory is removed from disk',
  cp: 'the data is copied to a new place on disk',
  mv: 'only the directory entry changes: no data is copied',
  rm: 'the directory entry is removed and the space is freed',
  readlink: 'the link file is read from disk',
  tar: 'the files are read and one archive file is written',
  gzip: 'the file is read, shrunk and written back',
  gunzip: 'the .gz file is read and the original is written back',
  zip: 'the files are read, shrunk and packed into one file',
  unzip: 'the files are written out to disk',
  grep: 'each line is read and compared against the pattern',
  find: 'every directory entry below is read and tested against the predicates',
  locate: 'the path of every match is printed',
  which: 'the result is the first matching folder in PATH',
  whereis: 'the result is whichever standard folders contain it',
  nano: 'the file contents come back from disk',
  vim: 'the file contents come back from disk',
  uniq: 'each line is compared with the one before it',
  cut: 'each line is split and the chosen columns are kept',
  tr: 'each character is checked against the translation table',
  sed: 'each line is tested against the script and changed if it matches',
  awk: 'each line is split into fields and the pattern/action runs',
  diff: 'both files are read and compared line by line',
}

// tokens for one line: quoted strings, the multi-char operators first, then single-char operators, then plain words
const TOKEN_RE = /"[^"]*"|'[^']*'|2>>|2>|>>|&&|[<>|;&]|[^\s<>|;&"']+/g
const SPLIT_OPS = new Set(['|', '&&', ';'])

function parseSegment(toks) {
  const [command, ...rest] = toks
  const cmd = command ?? ''
  const options = []
  const args = []
  const roles = []
  let redirect = null
  let input = null
  let errRedirect = null
  let pending = null
  let mode = null
  const isOpt = (t) => t.startsWith('-') && t.length > 1
  const takesValue = (t) => {
    if ((cmd === 'head' || cmd === 'tail') && (t === '-n' || t === '-c')) return true
    if (cmd === 'tar' && (t === '-C' || /^-?[a-zA-Z]*f$/.test(t))) return true
    if (cmd === 'unzip' && t === '-d') return true
    if (cmd === 'find' && t in FIND_PRED_HINT) return true
    if (cmd === 'cut' && (t === '-d' || t === '-f' || t === '-c')) return true
    if (cmd === 'awk' && t === '-F') return true
    return false
  }
  const items = rest.slice()
  if (cmd === 'tar' && items.length && /^[cxtvzf]+$/.test(items[0])) items[0] = '-' + items[0]
  for (let i = 0; i < items.length; i++) {
    const t = items[i]
    if (t === '>' || t === '>>') {
      redirect = { op: t, target: items[i + 1] ?? '' }
      i++
      continue
    }
    if (t === '2>' || t === '2>>') {
      errRedirect = { op: t, target: items[i + 1] ?? '' }
      i++
      continue
    }
    if (t === '<') {
      input = items[i + 1] ?? ''
      i++
      continue
    }
    if (isOpt(t)) {
      options.push(t)
      if (cmd === 'tar') mode = mode || (t.match(/[cxt]/) || [null])[0]
      pending = takesValue(t) ? t : null
    } else {
      args.push(t)
      roles.push(pending)
      pending = null
    }
  }
  return { command: cmd, options, args, roles, redirect, input, errRedirect, mode }
}

// splits a line on top-level |, && and ; into segments, each parsed on its own.
// the first segment's fields are also spread at the top level, so single-command
// lines (almost every lesson step) read exactly as before.
export function parseCommand(line) {
  const toks = line.match(TOKEN_RE) || []
  const groups = []
  const connectors = []
  let cur = []
  for (const t of toks) {
    if (SPLIT_OPS.has(t)) {
      groups.push(cur)
      connectors.push(t)
      cur = []
    } else cur.push(t)
  }
  groups.push(cur)
  const segments = groups.map(parseSegment)
  return { ...segments[0], segments, connectors }
}

// the furthest a whole line reaches: the deepest any of its segments goes
function lineReach(parts) {
  return Math.max(...parts.segments.map((s) => reachFor(s.command, !!s.redirect || !!s.input || !!s.errRedirect)))
}

const joinSegments = (segments, connectors) =>
  segments.map((s, i) => (i ? ` ${connectors[i - 1]} ` : '') + s.command).join('')

// how far along terminal(0) > shell(1) > kernel(2) > filesystem(3) a command travels
export function reachFor(cmd, redirect = false) {
  if (cmd === 'clear') return 0
  if (cmd === 'sudo') return 1
  if (['cd', 'pwd'].includes(cmd) && !redirect) return cmd === 'cd' ? 2 : 1
  if (redirect) return 3
  if (['uname', 'whoami', 'id', 'hostname'].includes(cmd)) return 2
  if (['echo', 'help'].includes(cmd)) return 1
  if (cmd === 'tr') return 2
  if (!CMD_HINT[cmd]) return 1
  return 3
}

export function optionHint(cmd, opt) {
  if (opt === '--help') return 'show usage'
  if (opt.startsWith('--')) return 'long option'
  if (/^-\d+$/.test(opt)) return 'number of lines'
  if (cmd === 'find') return FIND_PRED_HINT[opt] ?? 'changes behaviour'
  const map = FLAG_HINT[cmd] || {}
  const parts = opt.slice(1).split('').map((ch) => map[ch]).filter(Boolean)
  return parts.length ? parts.join(' + ') : 'changes behaviour'
}

export function argHint(cmd, arg, role = null, parts = null) {
  if (role) {
    if (cmd === 'head' || cmd === 'tail') return 'how many lines'
    if (cmd === 'tar' && role.endsWith('f')) return 'the archive file'
    if (cmd === 'tar' && role === '-C') return 'folder to switch to'
    if (cmd === 'unzip') return 'where to extract'
    if (cmd === 'find') return FIND_PRED_HINT[role] ?? 'a value'
    if (cmd === 'cut') return role === '-d' ? 'the delimiter between fields' : role === '-f' ? 'which fields to keep' : 'which characters to keep'
    if (cmd === 'awk' && role === '-F') return 'the field separator'
  }
  if (cmd === 'find' && !role) return 'where to start searching'
  if (cmd === 'which' || cmd === 'whereis') return 'which command'
  if (cmd === 'locate') return 'text to search for in every path'
  if (cmd === 'grep' && parts) return parts.args[0] === arg ? 'the pattern to search for' : 'file to search in'
  if (cmd === 'sed' && parts) return parts.args[0] === arg ? 'the sed script' : 'file to change'
  if (cmd === 'awk' && parts) return parts.args[0] === arg ? 'the awk program' : 'file to read'
  if (cmd === 'tr' && parts) return parts.args.indexOf(arg) === 0 ? 'characters to translate (or delete) from' : 'characters to translate to'
  if (cmd === 'uniq') return 'file to scan for duplicate lines'
  if (cmd === 'diff' && parts) return parts.args.indexOf(arg) === 0 ? 'the first file' : 'the second file'
  if ((cmd === 'nano' || cmd === 'vim') && arg) return 'the file to edit'
  if (/[*?]/.test(arg)) return 'pattern (the shell expands it)'
  if (cmd === 'echo') return 'text to print'
  if (cmd === 'man') return 'which manual page'
  if (cmd === 'tar' && parts) return parts.mode === 'c' ? 'what to bundle' : 'what to pick out'
  if (cmd === 'zip' && parts) return parts.args[0] === arg ? 'the zip file to make' : 'what to add'
  if (cmd === 'unzip') return 'the zip file'
  if (cmd === 'gzip' || cmd === 'gunzip') return 'file to (de)compress'
  if (cmd === 'ln' && parts) {
    const i = parts.args.indexOf(arg)
    return i === 0 ? 'the target' : 'the new link name'
  }
  if ((cmd === 'cp' || cmd === 'mv') && parts) {
    const i = parts.args.indexOf(arg)
    return i === parts.args.length - 1 && parts.args.length > 1 ? 'destination' : 'source'
  }
  if (arg === '-') return 'previous directory'
  if (arg === '..') return 'parent directory'
  if (arg === '.') return 'this directory'
  if (arg.startsWith('~')) return 'path from home'
  if (arg.startsWith('/')) return 'absolute path'
  return 'relative path'
}

export function hopCaption(cmd, nodeId, parts = null) {
  const multi = parts && parts.segments && parts.segments.length > 1
  const hasPipe = multi && parts.connectors.includes('|')
  const last = multi ? parts.segments[parts.segments.length - 1] : null

  if (nodeId === 'shell') {
    if (multi) return `bash runs each part in turn: ${joinSegments(parts.segments, parts.connectors)}`
    if (!CMD_HINT[cmd]) return `bash searches your PATH for "${cmd}" and finds nothing`
    return BUILTIN.has(cmd)
      ? `${cmd} is built into bash, so the shell runs it itself`
      : `bash finds the ${cmd} program and starts it`
  }
  if (nodeId === 'kernel') {
    if (hasPipe) return 'the kernel copies bytes straight from one program into the next: no file is involved'
    if (multi) return KERNEL_TEXT[last.command] ?? 'each program asks the kernel for help in turn'
    return KERNEL_TEXT[cmd] ?? 'the program asks the kernel for help'
  }
  if (parts && parts.redirect && cmd === 'echo') return 'the text is written into the file instead of the screen'
  if (cmd === 'ln') return parts && parts.options.some((o) => o.includes('s'))
    ? 'a tiny new file is written that holds only a path'
    : 'a second name is added for the same inode: no data is copied'
  if (cmd === 'cp' && parts && parts.options.some((o) => /r|R/.test(o))) return 'every file inside is copied to a new place on disk'
  if (cmd === 'rm' && parts && parts.options.some((o) => /r|R/.test(o))) return 'the folder and everything inside it is removed from disk'
  if (multi) return FS_TEXT[last.command] ?? 'the last command in the line produces the result'
  return FS_TEXT[cmd] ?? 'data is read from disk'
}

// The timeline of one step: a flat list of phases, each lasting `ms` at 1x speed.
// A line with |, && or ; builds up chips for each segment in turn (with a connector
// phase between them), then takes one combined trip to the shell/kernel/filesystem.
export function buildPlan(cmds, idleMs = 1800) {
  const plan = []
  cmds.forEach((c, j) => {
    const p = parseCommand(c)
    p.segments.forEach((seg, si) => {
      if (si > 0) plan.push({ kind: 'op', j, si, op: p.connectors[si - 1], ms: 500 })
      plan.push({ kind: 'cmd', j, si, ms: 700 })
      seg.options.forEach((_, k) => plan.push({ kind: 'opt', j, si, k, ms: 600 }))
      seg.args.forEach((_, k) => plan.push({ kind: 'arg', j, si, k, ms: 600 }))
      if (seg.input) plan.push({ kind: 'input', j, si, ms: 600 })
      if (seg.redirect) plan.push({ kind: 'redir', j, si, ms: 600 })
      if (seg.errRedirect) plan.push({ kind: 'redir', j, si, ms: 600 })
    })
    plan.push({ kind: 'enter', j, ms: 550 })
    for (let h = 1; h <= lineReach(p); h++) plan.push({ kind: 'hop', j, node: h, ms: 650 })
    plan.push({ kind: 'back', j, ms: 700 })
    plan.push({ kind: 'out', j, ms: 700 })
  })
  if (!cmds.length) plan.push({ kind: 'idle', ms: idleMs })
  plan.push({ kind: 'done', ms: 0 })
  return plan
}

// What should be on screen while the animation is at phase `idx`
export function deriveView(plan, idx, cmds, speed) {
  const phase = plan[idx]
  let entered = 0
  let outputs = 0
  for (let i = 0; i <= idx; i++) {
    if (plan[i].kind === 'enter') entered = plan[i].j + 1
    if (plan[i].kind === 'out') outputs = plan[i].j + 1
  }
  let j = -1
  for (let i = idx; i >= 0; i--) {
    if (plan[i].j !== undefined) {
      j = plan[i].j
      break
    }
  }
  const view = {
    phase, j, entered, outputs, parts: null,
    segViews: [],
    reach: -1, maxNode: 0, activeNode: -1,
    packet: { visible: false, node: 0, kind: 'cmd', ms: 250, text: '' },
    done: phase.kind === 'done',
  }
  if (j < 0) return view

  const parts = parseCommand(cmds[j])
  view.parts = parts
  view.reach = lineReach(parts)
  view.segViews = parts.segments.map(() => ({ cmdShown: false, optsShown: 0, argsShown: 0, redirShown: false, inputShown: false, opShown: false }))

  let entering = false
  let finished = false
  let backed = false
  let node = 0
  for (let i = 0; i <= idx; i++) {
    const p = plan[i]
    if (p.j !== j) continue
    const sv = view.segViews[p.si ?? 0]
    if (p.kind === 'cmd') sv.cmdShown = true
    else if (p.kind === 'opt') sv.optsShown++
    else if (p.kind === 'arg') sv.argsShown++
    else if (p.kind === 'redir') sv.redirShown = true
    else if (p.kind === 'input') sv.inputShown = true
    else if (p.kind === 'op') sv.opShown = true
    else if (p.kind === 'enter') {
      entering = true
      node = 0
    } else if (p.kind === 'hop') {
      node = p.node
      view.maxNode = p.node
    } else if (p.kind === 'back') {
      backed = true
      node = 0
    } else if (p.kind === 'out') finished = true
  }
  view.activeNode = node
  view.packet = {
    visible: entering && !finished,
    node,
    kind: backed ? 'out' : 'cmd',
    ms: phase.kind === 'hop' || phase.kind === 'back' ? phase.ms / speed : 250,
    text: backed ? 'result' : cmds[j],
  }
  return view
}

// share of the step's animation that is finished at the END of phase idx
export function progressFrac(plan, idx) {
  const total = plan.reduce((s, p) => s + p.ms, 0)
  if (!total) return 1
  let upto = 0
  for (let i = 0; i <= idx; i++) upto += plan[i].ms
  return upto / total
}

const ERROR_LINE = /^(bash|ls|cat|tree|uname|cd|head|tail|wc|sort|cp|mv|rm|mkdir|rmdir|touch|ln|tar|gzip|gunzip|zip|unzip|stat|file|readlink|less|man|sudo|grep|find|locate|which|whereis): |: (No such file or directory|Permission denied|Is a directory|Not a directory|File exists|Directory not empty)$|^No manual entry|^\s*zip (error|warning)/
export const isErrorLine = (line) => typeof line === 'string' && ERROR_LINE.test(line)

const OP_CAPTION = {
  '|': "A pipe sends this command's output straight into the next command",
  '&&': 'This only runs if the command before it just succeeded',
  ';': 'A semicolon just means: run this next, either way',
}

export function captionFor(view, isErr) {
  const k = view.phase.kind
  const si = view.phase.si ?? 0
  const seg = view.parts?.segments?.[si]
  const cmd = seg?.command ?? view.parts?.command
  if (k === 'op') return OP_CAPTION[view.phase.op] ?? 'Connects this command to the next one'
  if (k === 'cmd') return si > 0 ? 'The next command in the line' : 'The command: which program to run'
  if (k === 'opt') return 'An option starts with a dash and switches a behaviour on'
  if (k === 'arg') return 'An argument says what the command works on'
  if (k === 'input') return 'A redirect feeds a file in as input, instead of typing it'
  if (k === 'redir') return 'A redirect sends the output into a file instead of the screen'
  if (k === 'enter') return 'Enter sends the whole line to the shell'
  if (k === 'hop') return hopCaption(cmd, NODE_IDS[view.phase.node], view.parts)
  if (k === 'back') return isErr ? 'The error message travels back to the terminal' : 'The result travels back to the terminal'
  if (k === 'out' || k === 'done') {
    if (!view.parts) return 'Read the explanation on the right'
    return view.parts.redirect && !isErr ? 'Nothing is printed: the output went into the file' : 'Back at your prompt (a quiet command prints nothing)'
  }
  return ''
}

// "commands you saw in this lesson" for the Recap step
export function recapChips(steps) {
  const seen = new Set()
  const out = []
  steps.forEach((s) =>
    (s.terminal || []).forEach((t) => {
      const p = parseCommand(t.cmd)
      if (!CMD_HINT[p.command]) return
      const text = [p.command, ...p.options].join(' ')
      if (seen.has(text)) return
      seen.add(text)
      out.push({ text, hint: p.options.length ? optionHint(p.command, p.options[0]) : CMD_HINT[p.command] })
    })
  )
  return out.slice(0, 12)
}
