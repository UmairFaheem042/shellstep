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
}

const BUILTIN = new Set(['cd', 'pwd', 'echo', 'help', 'clear'])
export const NODE_IDS = ['terminal', 'shell', 'kernel', 'fs']

const FLAG_HINT = {
  ls: { a: 'all files', A: 'almost all', l: 'long format', h: 'human sizes', R: 'recursive', r: 'reverse', t: 'newest first', S: 'largest first', 1: 'one per line' },
  uname: { a: 'everything', r: 'kernel release', s: 'kernel name', m: 'hardware', n: 'host name' },
  tree: { a: 'all files' },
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
  cd: 'asks the kernel to change this process\'s directory',
}

const FS_TEXT = {
  ls: 'the directory entries are read from disk',
  tree: 'every folder below is read from disk',
  cat: 'the file contents come back from disk',
  man: 'the manual text is read from /usr/share/man',
}

export function parseCommand(line) {
  const toks = line.match(/"[^"]*"|'[^']*'|\S+/g) || []
  const [command, ...rest] = toks
  const isOpt = (t) => t.startsWith('-') && t.length > 1
  return { command: command ?? '', options: rest.filter(isOpt), args: rest.filter((t) => !isOpt(t)) }
}

// how far along terminal(0) > shell(1) > kernel(2) > filesystem(3) a command travels
export function reachFor(cmd) {
  if (['ls', 'tree', 'cat', 'man'].includes(cmd)) return 3
  if (['uname', 'whoami', 'id', 'hostname', 'cd'].includes(cmd)) return 2
  if (cmd === 'clear') return 0
  return 1
}

export function optionHint(cmd, opt) {
  if (opt === '--help') return 'show usage'
  if (opt.startsWith('--')) return 'long option'
  const map = FLAG_HINT[cmd] || {}
  const parts = opt.slice(1).split('').map((ch) => map[ch]).filter(Boolean)
  return parts.length ? parts.join(' + ') : 'changes behaviour'
}

export function argHint(cmd, arg) {
  if (/[*?]/.test(arg)) return 'pattern (the shell expands it)'
  if (cmd === 'echo') return 'text to print'
  if (cmd === 'man') return 'which manual page'
  if (arg === '-') return 'previous directory'
  if (arg === '..') return 'parent directory'
  if (arg === '.') return 'this directory'
  if (arg.startsWith('~')) return 'path from home'
  if (arg.startsWith('/')) return 'absolute path'
  return 'relative path'
}

export function hopCaption(cmd, nodeId) {
  if (nodeId === 'shell') {
    if (!CMD_HINT[cmd]) return `bash searches your PATH for "${cmd}" and finds nothing`
    return BUILTIN.has(cmd)
      ? `${cmd} is built into bash, so the shell runs it itself`
      : `bash finds the ${cmd} program and starts it`
  }
  if (nodeId === 'kernel') return KERNEL_TEXT[cmd] ?? 'the program asks the kernel for help'
  return FS_TEXT[cmd] ?? 'data is read from disk'
}

// The timeline of one step: a flat list of phases, each lasting `ms` at 1x speed
export function buildPlan(cmds, idleMs = 1800) {
  const plan = []
  cmds.forEach((c, j) => {
    const p = parseCommand(c)
    plan.push({ kind: 'cmd', j, ms: 700 })
    p.options.forEach((_, k) => plan.push({ kind: 'opt', j, k, ms: 600 }))
    p.args.forEach((_, k) => plan.push({ kind: 'arg', j, k, ms: 600 }))
    plan.push({ kind: 'enter', j, ms: 550 })
    for (let h = 1; h <= reachFor(p.command); h++) plan.push({ kind: 'hop', j, node: h, ms: 650 })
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
    cmdShown: false, optsShown: 0, argsShown: 0,
    reach: -1, maxNode: 0, activeNode: -1,
    packet: { visible: false, node: 0, kind: 'cmd', ms: 250, text: '' },
    done: phase.kind === 'done',
  }
  if (j < 0) return view

  const parts = parseCommand(cmds[j])
  view.parts = parts
  view.reach = reachFor(parts.command)

  let entering = false
  let finished = false
  let backed = false
  let node = 0
  for (let i = 0; i <= idx; i++) {
    const p = plan[i]
    if (p.j !== j) continue
    if (p.kind === 'cmd') view.cmdShown = true
    else if (p.kind === 'opt') view.optsShown++
    else if (p.kind === 'arg') view.argsShown++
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
    text: backed ? 'output' : cmds[j],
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

export function captionFor(view, isErr) {
  const k = view.phase.kind
  const cmd = view.parts?.command
  if (k === 'cmd') return 'The command: which program to run'
  if (k === 'opt') return 'An option starts with a dash and switches a behaviour on'
  if (k === 'arg') return 'An argument says what the command works on'
  if (k === 'enter') return 'Enter sends the whole line to the shell'
  if (k === 'hop') return hopCaption(cmd, NODE_IDS[view.phase.node])
  if (k === 'back') return isErr ? 'The error message travels back to the terminal' : 'The result travels back to the terminal'
  if (k === 'out' || k === 'done') return view.parts ? 'The output appears in your terminal' : 'Read the explanation on the right'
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