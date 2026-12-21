// Commands that read, change and bundle files in the virtual filesystem.
// shell.js merges `fileCommands` and `fileDocs` into its own tables.

import { cloneNode, cmpName, getNode, newDir, newFile, newLink, normalize, realPath, resolve, splitPath } from './fs'
import { canRead, canWrite, plural, stamp } from './util'
import { gidOfGroup, uidOf } from './usersops'

const err = (...lines) => ({ out: lines, fail: true })
const baseName = (p) => {
  const t = p.replace(/\/+$/, '')
  return t.slice(t.lastIndexOf('/') + 1) || t
}
const joinShown = (destArg, name) => destArg.replace(/\/+$/, '') + '/' + name
const absOf = (sh, p) => resolve(sh.cwd, p)
const sortedNames = (node) => Object.keys(node.children).sort(cmpName)
const linesOf = (node) => (node.content === '' ? [] : node.content.replace(/\n$/, '').split('\n'))
const typeChar = (n) => (n.type === 'dir' ? 'd' : n.type === 'link' ? 'l' : '-')
const touchParent = (parent, t) => {
  parent.mtime = t
}

// short options (bundled like -rf) and a few long ones
export function parseFlags(cmd, args, short, long = {}) {
  const flags = new Set()
  const rest = []
  let end = false
  for (const a of args) {
    if (!end && a === '--') {
      end = true
    } else if (!end && a.startsWith('--')) {
      if (!long[a]) return { error: [`${cmd}: unrecognized option '${a}'`, `Try '${cmd} --help' for more information.`] }
      flags.add(long[a])
    } else if (!end && a.startsWith('-') && a.length > 1) {
      for (const ch of a.slice(1)) {
        if (!short.includes(ch)) return { error: [`${cmd}: invalid option -- '${ch}'`, `Try '${cmd} --help' for more information.`] }
        flags.add(ch)
      }
    } else rest.push(a)
  }
  return { flags, rest }
}

/* ---------- docs for --help and man ---------- */

export const fileDocs = {
  cat: {
    short: 'print files',
    synopsis: 'cat [OPTION]... [FILE]...',
    desc: 'Print the contents of each FILE to the screen, one after another.',
    options: [['-n', 'number all output lines']],
  },
  head: {
    short: 'print the first lines of files',
    synopsis: 'head [-n COUNT] [FILE]...',
    desc: 'Print the first 10 lines of each FILE, or the first COUNT lines with -n.',
    options: [['-n N', 'print the first N lines (also -N)']],
  },
  tail: {
    short: 'print the last lines of files',
    synopsis: 'tail [-n COUNT] [-f] [FILE]...',
    desc: 'Print the last 10 lines of each FILE, or the last COUNT lines with -n.',
    options: [['-n N', 'print the last N lines (also -N)'], ['-f', 'keep the file open and print new lines as they arrive']],
  },
  wc: {
    short: 'count lines, words and bytes',
    synopsis: 'wc [-lwc] [FILE]...',
    desc: 'Print line, word and byte counts for each FILE. With no options, print all three.',
    options: [['-l', 'lines only'], ['-w', 'words only'], ['-c', 'bytes only']],
  },
  less: {
    short: 'page through a file',
    synopsis: 'less FILE',
    desc: 'Show a file one screen at a time. Space moves down, / searches, q quits.',
    options: [],
  },
  sort: {
    short: 'sort lines of text',
    synopsis: 'sort [-rnhu] [FILE]...',
    desc: 'Sort the lines of each FILE, or of standard input if none is given, and print them in order.',
    options: [
      ['-r', 'reverse the order'],
      ['-n', 'sort by numeric value instead of text'],
      ['-h', 'sort by human-readable sizes such as 4.0K, 12M and 3G'],
      ['-u', 'drop duplicate lines, keeping one of each'],
    ],
  },
  file: { short: 'determine the type of a file', synopsis: 'file FILE...', desc: 'Look at what a file really is, whatever its name says.', options: [] },
  stat: {
    short: 'display file status',
    synopsis: 'stat FILE...',
    desc: 'Show size, permissions, owner, inode number, link count and timestamps.',
    options: [],
  },
  touch: {
    short: 'create a file or update its time',
    synopsis: 'touch [-c] FILE...',
    desc: 'Create each FILE if it does not exist, otherwise set its modification time to now.',
    options: [['-c', 'do not create files that do not exist']],
  },
  mkdir: {
    short: 'make directories',
    synopsis: 'mkdir [-pv] DIRECTORY...',
    desc: 'Create each DIRECTORY.',
    options: [['-p', 'make parent directories as needed, no error if it exists'], ['-v', 'print a message for each created directory']],
  },
  rmdir: { short: 'remove empty directories', synopsis: 'rmdir DIRECTORY...', desc: 'Remove each DIRECTORY, but only if it is empty.', options: [] },
  cp: {
    short: 'copy files and directories',
    synopsis: 'cp [-rnv] SOURCE... DEST',
    desc: 'Copy SOURCE to DEST, or several SOURCEs into the directory DEST.',
    options: [['-r', 'copy directories recursively'], ['-n', 'do not overwrite an existing file'], ['-v', 'explain what is being done']],
  },
  mv: {
    short: 'move or rename files',
    synopsis: 'mv [-nv] SOURCE... DEST',
    desc: 'Rename SOURCE to DEST, or move several SOURCEs into the directory DEST.',
    options: [['-n', 'do not overwrite an existing file'], ['-v', 'explain what is being done']],
  },
  rm: {
    short: 'remove files or directories',
    synopsis: 'rm [-rfv] FILE...',
    desc: 'Remove each FILE. There is no trash can: removed files are gone.',
    options: [['-r', 'remove directories and their contents'], ['-f', 'ignore missing files, never ask'], ['-v', 'explain what is being done']],
  },
  ln: {
    short: 'make links between files',
    synopsis: 'ln [-sfv] TARGET [LINK_NAME]',
    desc: 'Create a hard link to TARGET, or a symbolic link with -s.',
    options: [['-s', 'make a symbolic link instead of a hard link'], ['-f', 'replace an existing LINK_NAME'], ['-v', 'print the name of each link']],
  },
  readlink: {
    short: 'print where a symbolic link points',
    synopsis: 'readlink [-f] FILE',
    desc: 'Print the target of a symbolic link.',
    options: [['-f', 'print the full real path, resolving every link']],
  },
  tar: {
    short: 'bundle and unbundle files',
    synopsis: 'tar [-czxtvf] [-C DIR] [FILE]... ',
    desc: 'Create, list or extract an archive. Without -z the archive is just bundled, not smaller.',
    options: [
      ['-c', 'create an archive'],
      ['-x', 'extract an archive'],
      ['-t', 'list the contents'],
      ['-f F', 'the archive file is F (must come last in a bundle like -czf)'],
      ['-z', 'compress with gzip'],
      ['-v', 'list files as they are processed'],
      ['-C D', 'change to directory D first'],
    ],
  },
  gzip: {
    short: 'compress files',
    synopsis: 'gzip [-dkv] FILE...',
    desc: 'Compress each FILE into FILE.gz and delete the original.',
    options: [['-k', 'keep the original file'], ['-d', 'decompress'], ['-v', 'show the compression ratio']],
  },
  gunzip: { short: 'decompress .gz files', synopsis: 'gunzip [-kv] FILE.gz...', desc: 'Same as gzip -d.', options: [['-k', 'keep the .gz file']] },
  zip: {
    short: 'package files into a .zip archive',
    synopsis: 'zip [-r] ARCHIVE.zip FILE...',
    desc: 'Add files to a zip archive, compressing each one.',
    options: [['-r', 'go into directories recursively']],
  },
  unzip: {
    short: 'list or extract a .zip archive',
    synopsis: 'unzip [-lo] ARCHIVE.zip [-d DIR]',
    desc: 'Extract all files of a zip archive.',
    options: [['-l', 'list the contents only'], ['-o', 'overwrite existing files'], ['-d D', 'extract into directory D']],
  },
}

/* ---------- reading ---------- */

function parseCount(cmd, v) {
  const m = /^([+-]?)(\d+)$/.exec(v)
  if (!m) return { error: [`${cmd}: invalid number of lines: '${v}'`] }
  if (m[1] === '-' && cmd === 'head') return { error: ['head: negative counts are not simulated here'] }
  return { n: parseInt(m[2], 10), plus: m[1] === '+' }
}

function headTail(cmd, sh, args, stdin) {
  let n = 10
  let plus = false
  let follow = false
  const files = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    let r = null
    if (a === '-n' || a === '--lines') {
      if (args[i + 1] === undefined) return err(`${cmd}: option requires an argument -- 'n'`)
      r = parseCount(cmd, args[++i])
    } else if (/^-n./.test(a)) r = parseCount(cmd, a.slice(2))
    else if (a.startsWith('--lines=')) r = parseCount(cmd, a.slice(8))
    else if (/^-\d+$/.test(a)) r = parseCount(cmd, a.slice(1))
    else if (cmd === 'tail' && (a === '-f' || a === '--follow')) follow = true
    else if (a.startsWith('-') && a.length > 1) return err(`${cmd}: invalid option -- '${a.replace(/^-+/, '')}'`)
    else files.push(a)
    if (r) {
      if (r.error) return err(...r.error)
      n = r.n
      plus = r.plus
    }
  }
  if (!files.length) {
    if (stdin === null) return err(`${cmd}: give it a file name, for example: ${cmd} notes.txt`)
    const out = []
    if (cmd === 'head') out.push(...stdin.slice(0, n))
    else if (plus) out.push(...stdin.slice(Math.max(0, n - 1)))
    else if (n > 0) out.push(...stdin.slice(-n))
    return { out }
  }
  const out = []
  files.forEach((a) => {
    const node = getNode(sh.fs, absOf(sh, a))
    if (!node) return out.push(`${cmd}: cannot open '${a}' for reading: No such file or directory`)
    if (node.type === 'dir') return out.push(`${cmd}: error reading '${a}': Is a directory`)
    if (!canRead(node)) return out.push(`${cmd}: cannot open '${a}' for reading: Permission denied`)
    if (node.binary) return out.push(`${cmd}: ${a}: binary file (contents not shown here)`)
    if (files.length > 1) {
      if (out.length) out.push('')
      out.push(`==> ${a} <==`)
    }
    const lines = linesOf(node)
    if (cmd === 'head') out.push(...lines.slice(0, n))
    else if (plus) out.push(...lines.slice(Math.max(0, n - 1)))
    else if (n > 0) out.push(...lines.slice(-n))
  })
  if (follow && files.length === 1 && !out.some((o) => o.startsWith('tail:'))) {
    out.push('(tail -f now waits for new lines. Ctrl+C stops it. Waiting is not simulated here.)')
  }
  return { out }
}

const countsOf = (node) => ({
  lines: node.lines ?? (node.content.match(/\n/g) || []).length,
  words: node.words ?? node.content.split(/\s+/).filter(Boolean).length,
  bytes: node.size,
})

const FILE_KINDS = [
  [/\.jpe?g$/i, 'JPEG image data, JFIF standard 1.01'],
  [/\.png$/i, 'PNG image data'],
  [/\.pdf$/i, 'PDF document, version 1.7'],
  [/\.(tar\.gz|tgz|gz)$/i, 'gzip compressed data, from Unix'],
  [/\.tar$/i, 'POSIX tar archive (GNU)'],
  [/\.zip$/i, 'Zip archive data, at least v2.0 to extract'],
  [/\.xlsx$/i, 'Microsoft Excel 2007+'],
]

function describe(sh, a, node, abs) {
  if (node.type === 'dir') return 'directory'
  if (node.type === 'link') {
    const real = getNode(sh.fs, abs)
    return real ? `symbolic link to ${node.target}` : `broken symbolic link to ${node.target}`
  }
  const name = baseName(a)
  if (node.binary) {
    for (const [re, text] of FILE_KINDS) if (re.test(name)) return text
    return node.mode[2] === 'x' ? 'ELF 64-bit LSB pie executable, x86-64, dynamically linked' : 'data'
  }
  if (node.content === '') return 'empty'
  if (node.content.startsWith('#!')) return 'Bourne-Again shell script, ASCII text executable'
  return 'ASCII text'
}

const octal = (mode) => {
  const bits = (s) => (s[0] === 'r' ? 4 : 0) + (s[1] === 'w' ? 2 : 0) + (/[xt]/.test(s[2]) ? 1 : 0)
  return (mode[8] === 't' ? '1' : '0') + bits(mode.slice(0, 3)) + bits(mode.slice(3, 6)) + bits(mode.slice(6, 9))
}

/* ---------- archives ---------- */

const COMPRESSED_RE = /\.(jpe?g|png|gif|pdf|gz|tgz|zip|xlsx|docx|bz2|xz|mp3|mp4)$/i
function ratioFor(name, node) {
  if (COMPRESSED_RE.test(name)) return 0.97
  if (node.binary) return 0.55
  if (/\.log$/i.test(name)) return 0.08
  if (/\.(csv|json)$/i.test(name)) return 0.2
  return 0.35
}
const packed = (name, node) => Math.round(node.size * ratioFor(name, node))

function tarBytes(items) {
  let total = 1024
  for (const it of items) {
    total += 512
    if (it.node.type === 'file') total += Math.ceil(it.node.size / 512) * 512
  }
  return Math.ceil(total / 10240) * 10240
}
const gzipTarBytes = (items) =>
  26 + items.reduce((s, it) => s + 60 + (it.node.type === 'file' ? packed(it.path, it.node) : 0), 0)
const gzipBytes = (name, node) =>
  node.archive && node.archive.kind === 'tar' && !node.archive.gz
    ? gzipTarBytes(node.archive.items)
    : 18 + name.length + packed(name, node)
const zipBytes = (items) =>
  22 + items.reduce((s, it) => s + 76 + 2 * it.path.length + (it.node.type === 'file' ? packed(it.path, it.node) : 0), 0)

function collectEntries(node, path, list, skip) {
  if (node === skip) return
  list.push({ path: node.type === 'dir' ? path + '/' : path, node })
  if (node.type === 'dir') for (const n of sortedNames(node)) collectEntries(node.children[n], path + '/' + n, list, skip)
}

// make every directory on the way to `abs`; returns the directory node or null
function mkdirP(sh, abs, t) {
  let node = sh.fs
  let cur = ''
  for (const part of abs.split('/').filter(Boolean)) {
    cur += '/' + part
    let child = getNode(sh.fs, cur)
    if (!child) {
      if (!canWrite(node)) return null
      child = newDir(sh.fs, { mtime: t })
      node.children[part] = child
      node.mtime = t
    } else if (child.type !== 'dir') return null
    node = child
  }
  return node
}

const selected = (items, members) =>
  members.length
    ? items.filter((it) => members.some((m) => it.path === m || it.path.startsWith(m.replace(/\/+$/, '') + '/')))
    : items

function tarCommand(sh, args) {
  let mode = null
  let verbose = false
  let gz = false
  let file = null
  let cdir = null
  const members = []
  const toks = args.slice()
  if (toks.length && /^[cxtvzf]+$/.test(toks[0])) toks[0] = '-' + toks[0]
  const hint = "Try 'tar --help' or 'tar --usage' for more information."
  for (let k = 0; k < toks.length; k++) {
    const a = toks[k]
    if (a.startsWith('--')) {
      const long = { '--create': 'c', '--extract': 'x', '--list': 't', '--verbose': 'v', '--gzip': 'z' }
      if (long[a]) toks.splice(k, 1, '-' + long[a]), k--
      else if (a === '--file') toks.splice(k, 1, '-f'), k--
      else return err(`tar: unrecognized option '${a}'`, hint)
    } else if (a.startsWith('-') && a.length > 1) {
      for (const ch of a.slice(1)) {
        if ('cxt'.includes(ch)) {
          if (mode && mode !== ch) return err("tar: You may not specify more than one '-Acdtrux', '--delete' or '--test-label' option", hint)
          mode = ch
        } else if (ch === 'v') verbose = true
        else if (ch === 'z') gz = true
        else if (ch === 'f' || ch === 'C') {
          const v = toks[++k]
          if (v === undefined) return err(`tar: option requires an argument -- '${ch}'`, hint)
          if (ch === 'f') file = v
          else cdir = v
        } else if (ch === 'j' || ch === 'J') return err('tar: only gzip (-z) is simulated in this practice shell')
        else return err(`tar: invalid option -- '${ch}'`, hint)
      }
    } else members.push(a)
  }
  if (!mode) return err("tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options", hint)
  if (!file) {
    return err(
      `tar: Refusing to ${mode === 'c' ? 'write archive contents to' : 'read archive contents from'} terminal (missing -f option?)`,
      'tar: Error is not recoverable: exiting now'
    )
  }
  const archAbs = absOf(sh, file)
  const t = stamp(sh)
  const out = []

  if (mode === 'c') {
    if (!members.length) return err('tar: Cowardly refusing to create an empty archive', hint)
    const baseAbs = cdir ? absOf(sh, cdir) : sh.cwd
    const existing = getNode(sh.fs, archAbs, false)
    const list = []
    let failed = false
    let warned = false
    for (const m of members) {
      const abs = m.startsWith('/') ? normalize(m) : resolve(baseAbs, m)
      const node = getNode(sh.fs, abs, false)
      if (!node) {
        out.push(`tar: ${m}: Cannot stat: No such file or directory`)
        failed = true
        continue
      }
      let path = m.replace(/\/+$/, '')
      if (path.startsWith('/')) {
        if (!warned) out.push("tar: Removing leading `/' from member names")
        warned = true
        path = path.replace(/^\/+/, '')
      }
      const before = list.length
      collectEntries(node, path, list, existing)
      if (verbose) out.push(...list.slice(before).map((e) => e.path))
    }
    if (failed) out.push('tar: Exiting with failure status due to previous errors')
    if (!list.length) return { out, fail: true }
    const items = list.map((e) => {
      const node = cloneNode(sh.fs, e.node)
      if (node.type === 'dir') node.children = {}
      return { path: e.path, node }
    })
    const { dir, name } = splitPath(archAbs)
    const parent = getNode(sh.fs, dir)
    if (!parent || parent.type !== 'dir') return err(`tar: ${file}: Cannot open: No such file or directory`, 'tar: Error is not recoverable: exiting now')
    if (!canWrite(parent)) return err(`tar: ${file}: Cannot open: Permission denied`, 'tar: Error is not recoverable: exiting now')
    const size = gz ? gzipTarBytes(items) : tarBytes(items)
    parent.children[name] = newFile(sh.fs, '', { binary: true, size, mtime: t, archive: { kind: 'tar', gz, items } })
    touchParent(parent, t)
    return { out }
  }

  const node = getNode(sh.fs, archAbs)
  if (!node) return err(`tar: ${file}: Cannot open: No such file or directory`, 'tar: Error is not recoverable: exiting now')
  if (!node.archive || node.archive.kind !== 'tar') {
    return err('tar: This does not look like a tar archive', 'tar: Skipping to next header', 'tar: Exiting with failure status due to previous errors')
  }
  const items = selected(node.archive.items, members)

  if (mode === 't') {
    if (!verbose) return { out: items.map((it) => it.path) }
    const w = Math.max(6, ...items.map((it) => String(it.node.size).length))
    return {
      out: items.map(
        (it) =>
          `${typeChar(it.node)}${it.node.mode} ${it.node.owner}/${it.node.group} ${String(it.node.size).padStart(w)} ${it.node.mtime} ${it.path}`
      ),
    }
  }

  // extract
  const destAbs = cdir ? absOf(sh, cdir) : sh.cwd
  const destNode = getNode(sh.fs, destAbs)
  if (!destNode || destNode.type !== 'dir') return err(`tar: ${cdir}: Cannot open: No such file or directory`, 'tar: Error is not recoverable: exiting now')
  let failed = false
  for (const it of items) {
    const abs = normalize(destAbs + '/' + it.path)
    const { dir, name } = splitPath(abs)
    if (it.node.type === 'dir') {
      const have = getNode(sh.fs, abs)
      if (!have) {
        const made = mkdirP(sh, abs, t)
        if (!made) {
          out.push(`tar: ${it.path.replace(/\/$/, '')}: Cannot mkdir: Permission denied`)
          failed = true
          continue
        }
        made.mtime = it.node.mtime
      }
    } else {
      const parent = mkdirP(sh, dir, t)
      if (!parent || !canWrite(parent)) {
        out.push(`tar: ${it.path}: Cannot open: Permission denied`)
        failed = true
        continue
      }
      const have = parent.children[name]
      if (have && have.type === 'dir') {
        out.push(`tar: ${it.path}: Cannot open: Is a directory`)
        failed = true
        continue
      }
      parent.children[name] = cloneNode(sh.fs, it.node)
      touchParent(parent, t)
    }
    if (verbose) out.push(it.path)
  }
  if (failed) out.push('tar: Exiting with failure status due to previous errors')
  return { out, fail: failed && !out.length }
}

function gzipCommand(sh, args, forceDecompress) {
  const name = forceDecompress ? 'gunzip' : 'gzip'
  const p = parseFlags(name, args, 'kdvf123456789', { '--keep': 'k', '--decompress': 'd', '--verbose': 'v', '--force': 'f' })
  if (p.error) return err(...p.error)
  if (!p.rest.length) return err(`${name}: compressed data not written to a terminal. Give it a file name.`)
  const decompress = forceDecompress || p.flags.has('d')
  const keep = p.flags.has('k')
  const out = []
  const t = stamp(sh)
  for (const a of p.rest) {
    const abs = absOf(sh, a)
    const node = getNode(sh.fs, abs)
    const { dir, name: fname } = splitPath(abs)
    const parent = getNode(sh.fs, dir)
    if (!node) {
      out.push(`${name}: ${a}: No such file or directory`)
      continue
    }
    if (node.type === 'dir') {
      out.push(`${name}: ${a} is a directory -- ignored`)
      continue
    }
    if (!parent || !canWrite(parent)) {
      out.push(`${name}: ${a}: Permission denied`)
      continue
    }
    if (!decompress) {
      if (/\.gz$/i.test(a)) {
        out.push(`${name}: ${a} already has .gz suffix -- unchanged`)
        continue
      }
      const target = fname + '.gz'
      if (parent.children[target] && !p.flags.has('f')) {
        out.push(`${name}: ${a}.gz already exists; not overwritten`)
        continue
      }
      const size = gzipBytes(fname, node)
      const gzNode = newFile(sh.fs, '', { binary: true, size, mode: node.mode, mtime: node.mtime, gz: { orig: keep ? cloneNode(sh.fs, node) : node } })
      if (node.archive) gzNode.archive = { ...node.archive, gz: true }
      parent.children[target] = gzNode
      if (!keep) delete parent.children[fname]
      touchParent(parent, t)
      if (p.flags.has('v')) {
        const pct = node.size ? ((1 - size / node.size) * 100).toFixed(1) : '0.0'
        out.push(`${a}:\t ${pct}% -- ${keep ? 'created' : 'replaced with'} ${a}.gz`)
      }
    } else {
      const m = /^(.*?)(\.tar)?\.(gz|tgz)$/i.exec(fname)
      if (!m) {
        out.push(`${name}: ${a}: unknown suffix -- ignored`)
        continue
      }
      let restored
      if (node.gz && node.gz.orig) restored = cloneNode(sh.fs, node.gz.orig)
      else if (node.archive && node.archive.gz) {
        restored = newFile(sh.fs, '', { binary: true, size: tarBytes(node.archive.items), mtime: node.mtime, archive: { ...node.archive, gz: false } })
      } else {
        out.push(`${name}: ${a}: not in gzip format`)
        continue
      }
      restored.mtime = node.mtime
      restored.mode = node.mode
      const target = m[3].toLowerCase() === 'tgz' ? m[1] + '.tar' : m[1] + (m[2] || '')
      if (parent.children[target] && !p.flags.has('f')) {
        out.push(`${name}: ${target} already exists; not overwritten`)
        continue
      }
      parent.children[target] = restored
      if (!keep) delete parent.children[fname]
      touchParent(parent, t)
      if (p.flags.has('v')) out.push(`${a}:\t -- ${keep ? 'created' : 'replaced with'} ${target}`)
    }
  }
  return { out }
}

function zipCommand(sh, args) {
  const p = parseFlags('zip', args, 'rqv', { '--recurse-paths': 'r' })
  if (p.error) return err(...p.error)
  if (p.rest.length < 2) return err('zip error: Nothing to do! (give it an archive name and files)')
  let archive = p.rest[0]
  if (!/\.[A-Za-z0-9]+$/.test(archive)) archive += '.zip'
  const archAbs = absOf(sh, archive)
  const { dir, name } = splitPath(archAbs)
  const parent = getNode(sh.fs, dir)
  if (!parent || parent.type !== 'dir') return err(`zip error: Could not create output file (${archive})`)
  if (!canWrite(parent)) return err(`zip error: Could not create output file (${archive}): Permission denied`)
  const existing = parent.children[name]
  const items = existing && existing.archive && existing.archive.kind === 'zip' ? existing.archive.items.slice() : []
  const out = []
  const added = []
  for (const m of p.rest.slice(1)) {
    const node = getNode(sh.fs, absOf(sh, m))
    if (!node) {
      out.push(`\tzip warning: name not matched: ${m}`)
      continue
    }
    const list = []
    const path = m.replace(/\/+$/, '').replace(/^\/+/, '')
    if (node.type === 'dir' && !p.flags.has('r')) list.push({ path: path + '/', node })
    else collectEntries(node, path, list, existing)
    for (const e of list) {
      if (e === undefined) continue
      const cl = { path: e.path, node: cloneNode(sh.fs, e.node) }
      if (cl.node.type === 'dir') cl.node.children = {}
      const i = items.findIndex((x) => x.path === cl.path)
      if (i >= 0) items[i] = cl
      else items.push(cl)
      added.push(cl)
    }
  }
  for (const e of added) {
    const isDir = e.node.type === 'dir'
    const pct = isDir || e.node.size === 0 ? 0 : Math.round((1 - ratioFor(e.path, e.node)) * 100)
    out.push(`  adding: ${e.path} (${isDir || e.node.size === 0 ? 'stored' : 'deflated'} ${pct}%)`)
  }
  if (!added.length) {
    out.push(`zip error: Nothing to do! (${archive})`)
    return { out, fail: true }
  }
  const t = stamp(sh)
  parent.children[name] = newFile(sh.fs, '', { binary: true, size: zipBytes(items), mtime: t, archive: { kind: 'zip', gz: false, items } })
  touchParent(parent, t)
  return { out }
}

function unzipCommand(sh, args) {
  let dirArg = null
  const rest = []
  const flags = new Set()
  for (let k = 0; k < args.length; k++) {
    const a = args[k]
    if (a === '-d') dirArg = args[++k]
    else if (a.startsWith('-') && a.length > 1) a.slice(1).split('').forEach((ch) => flags.add(ch))
    else rest.push(a)
  }
  if (!rest.length) return err('unzip: give it the name of a .zip file')
  const a = rest[0]
  let node = getNode(sh.fs, absOf(sh, a))
  if (!node && !/\.zip$/i.test(a)) node = getNode(sh.fs, absOf(sh, a + '.zip'))
  if (!node) return err(`unzip:  cannot find or open ${a}, ${a}.zip or ${a}.ZIP.`)
  if (!node.archive || node.archive.kind !== 'zip') {
    return err(`unzip:  End-of-central-directory signature not found. ${a} is not a zip file.`)
  }
  const items = node.archive.items
  const out = [`Archive:  ${a}`]
  if (flags.has('l')) {
    out.push('  Length      Date    Time    Name', '---------  ---------- -----   ----')
    let total = 0
    let n = 0
    for (const it of items) {
      const size = it.node.type === 'file' ? it.node.size : 0
      total += size
      n++
      out.push(`${String(size).padStart(9)}  ${it.node.mtime}   ${it.path}`)
    }
    out.push('---------                     -------', `${String(total).padStart(9)}                     ${plural(n, 'file', 'files')}`)
    return { out }
  }
  const t = stamp(sh)
  const destAbs = dirArg ? absOf(sh, dirArg) : sh.cwd
  if (!mkdirP(sh, destAbs, t)) return err(`unzip: cannot create extraction directory: ${dirArg}`)
  for (const it of items) {
    const abs = normalize(destAbs + '/' + it.path)
    const { dir, name } = splitPath(abs)
    if (it.node.type === 'dir') {
      if (!getNode(sh.fs, abs)) {
        const made = mkdirP(sh, abs, t)
        if (made) made.mtime = it.node.mtime
        out.push(`   creating: ${it.path}`)
      }
      continue
    }
    const parent = mkdirP(sh, dir, t)
    if (!parent || !canWrite(parent)) {
      out.push(`unzip: cannot create ${it.path}: Permission denied`)
      continue
    }
    if (parent.children[name] && !flags.has('o')) {
      out.push(`  skipping: ${it.path}  (already exists, use unzip -o to overwrite)`)
      continue
    }
    parent.children[name] = cloneNode(sh.fs, it.node)
    touchParent(parent, t)
    out.push(`  inflating: ${it.path}`)
  }
  return { out }
}

/* ---------- the command table ---------- */

export const fileCommands = {
  cat: (sh, args, stdin) => {
    const p = parseFlags('cat', args, 'n', { '--number': 'n' })
    if (p.error) return err(...p.error)
    if (!p.rest.length && stdin === null) return err('cat: give it a file name, for example: cat notes.txt')
    const out = []
    let n = 0
    const emit = (lines) => {
      for (const line of lines) out.push(p.flags.has('n') ? `${String(++n).padStart(6)}\t${line}` : line)
    }
    if (!p.rest.length) {
      emit(stdin)
      return { out }
    }
    for (const a of p.rest) {
      const node = getNode(sh.fs, absOf(sh, a))
      if (!node) out.push(`cat: ${a}: No such file or directory`)
      else if (node.type === 'dir') out.push(`cat: ${a}: Is a directory`)
      else if (!canRead(node)) out.push(`cat: ${a}: Permission denied`)
      else if (node.binary) out.push(`cat: ${a}: binary file (contents not shown here)`)
      else {
        emit(linesOf(node))
        if (node.sample) out.push(`[practice shell: only the first ${linesOf(node).length} of this file's ${node.lines} lines are shown]`)
      }
    }
    return { out }
  },

  head: (sh, args, stdin) => headTail('head', sh, args, stdin),
  tail: (sh, args, stdin) => headTail('tail', sh, args, stdin),

  sort: (sh, args, stdin) => {
    const p = parseFlags('sort', args, 'rnhu', { '--reverse': 'r', '--numeric-sort': 'n', '--human-numeric-sort': 'h', '--unique': 'u' })
    if (p.error) return err(...p.error)
    let lines
    if (p.rest.length) {
      lines = []
      for (const a of p.rest) {
        const node = getNode(sh.fs, absOf(sh, a))
        if (!node) return err(`sort: cannot read: ${a}: No such file or directory`)
        if (node.type === 'dir') return err(`sort: read failed: ${a}: Is a directory`)
        if (!canRead(node)) return err(`sort: cannot read: ${a}: Permission denied`)
        lines.push(...linesOf(node))
      }
    } else if (stdin !== null) {
      lines = stdin
    } else {
      return err('sort: give it a file name, for example: sort notes.txt')
    }
    let out = [...lines]
    if (p.flags.has('h')) {
      // 4.0K, 12M, 3G: the number times its unit, so that 900K sorts before 2M
      const size = (line) => {
        const m = /^\s*(\d+(?:\.\d+)?)([KMGT]?)/.exec(line)
        return m ? Number(m[1]) * 1024 ** ' KMGT'.indexOf(m[2] || ' ') : 0
      }
      out.sort((a, b) => size(a) - size(b) || (a < b ? -1 : a > b ? 1 : 0))
    } else if (p.flags.has('n')) out.sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0) || (a < b ? -1 : a > b ? 1 : 0))
    else out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    if (p.flags.has('u')) out = out.filter((line, i) => i === 0 || line !== out[i - 1])
    if (p.flags.has('r')) out.reverse()
    return { out }
  },

  wc: (sh, args, stdin) => {
    const p = parseFlags('wc', args, 'lwcm', { '--lines': 'l', '--words': 'w', '--bytes': 'c' })
    if (p.error) return err(...p.error)
    const f = p.flags
    const none = !f.has('l') && !f.has('w') && !f.has('c') && !f.has('m')
    const cols = [none || f.has('l') ? 'lines' : null, none || f.has('w') ? 'words' : null, none || f.has('c') || f.has('m') ? 'bytes' : null].filter(Boolean)
    const out = []
    if (!p.rest.length) {
      if (stdin === null) return err('wc: give it a file name, for example: wc notes.txt')
      const text = stdin.length ? stdin.join('\n') + '\n' : ''
      const row = countsOf({ content: text, size: text.length })
      const w = cols.length === 1 ? 1 : String(row.bytes).length
      out.push(cols.map((c) => String(row[c]).padStart(w)).join(' '))
      return { out }
    }
    const rows = []
    for (const a of p.rest) {
      const node = getNode(sh.fs, absOf(sh, a))
      if (!node) out.push(`wc: ${a}: No such file or directory`)
      else if (node.type === 'dir') out.push(`wc: ${a}: Is a directory`)
      else if (!canRead(node)) out.push(`wc: ${a}: Permission denied`)
      else rows.push({ name: a, ...countsOf(node) })
    }
    const total = { name: 'total', lines: 0, words: 0, bytes: 0 }
    rows.forEach((r) => cols.forEach((c) => (total[c] += r[c])))
    const w = cols.length === 1 && rows.length === 1 ? 1 : String(rows.reduce((s, r) => s + r.bytes, 0)).length
    const fmt = (r) => cols.map((c) => String(r[c]).padStart(w)).join(' ') + ' ' + r.name
    out.push(...rows.map(fmt))
    if (rows.length > 1) out.push(fmt(total))
    return { out }
  },

  less: (sh, args) => {
    if (!args.length) return err('Missing filename ("less --help" for help)')
    const a = args[0]
    const node = getNode(sh.fs, absOf(sh, a))
    if (!node) return err(`${a}: No such file or directory`)
    if (node.type === 'dir') return err(`${a} is a directory`)
    if (!canRead(node)) return err(`${a}: Permission denied`)
    if (node.binary) return err(`${a} may be a binary file.  See it anyway? (not shown here)`)
    const out = [...linesOf(node)]
    if (node.sample) out.push(`[practice shell: a sample of ${node.lines} lines]`)
    out.push('(END)', 'In a real terminal less takes over the screen: space = next page, /word = search, q = quit.')
    return { out }
  },

  file: (sh, args) => {
    if (!args.length) return err('Usage: file [OPTION...] [FILE...]')
    const out = args.map((a) => {
      const abs = absOf(sh, a)
      const node = getNode(sh.fs, abs, false)
      if (!node) return `${a}: cannot open '${a}' (No such file or directory)`
      return `${a}: ${describe(sh, a, node, abs)}`
    })
    return { out }
  },

  stat: (sh, args) => {
    if (!args.length) return err('stat: missing operand')
    const out = []
    for (const a of args) {
      const abs = absOf(sh, a)
      const node = getNode(sh.fs, abs, false)
      if (!node) {
        out.push(`stat: cannot statx '${a}': No such file or directory`)
        continue
      }
      const kind = node.type === 'dir' ? 'directory' : node.type === 'link' ? 'symbolic link' : node.size === 0 ? 'regular empty file' : 'regular file'
      const blocks = node.type === 'link' ? 0 : node.size === 0 ? 0 : Math.max(8, Math.ceil(node.size / 4096) * 8)
      const perms = `${typeChar(node)}${node.mode}`
      const links = node.type === 'dir' ? 2 + Object.values(node.children).filter((c) => c.type === 'dir').length : node.nlink ?? 1
      const uid = String(uidOf(sh, node.owner))
      const gid = String(gidOfGroup(sh, node.group))
      out.push(
        node.type === 'link' ? `  File: ${a} -> ${node.target}` : `  File: ${a}`,
        `  Size: ${String(node.size).padEnd(10)} Blocks: ${String(blocks).padEnd(8)} IO Block: 4096   ${kind}`,
        `Device: 8,1   Inode: ${String(node.ino).padEnd(10)} Links: ${links}`,
        `Access: (${octal(node.mode)}/${perms})  Uid: (${uid.padStart(5)}/${node.owner.padStart(7)})   Gid: (${gid.padStart(5)}/${node.group.padStart(7)})`,
        `Modify: ${node.mtime}:00.000000000 +0000`
      )
    }
    return { out }
  },

  readlink: (sh, args) => {
    const p = parseFlags('readlink', args, 'f', { '--canonicalize': 'f' })
    if (p.error) return err(...p.error)
    if (!p.rest.length) return err('readlink: missing operand')
    const out = []
    for (const a of p.rest) {
      const abs = absOf(sh, a)
      if (p.flags.has('f')) {
        const r = realPath(sh.fs, abs)
        if (r) out.push(r)
      } else {
        const node = getNode(sh.fs, abs, false)
        if (node && node.type === 'link') out.push(node.target)
      }
    }
    return { out }
  },

  touch: (sh, args) => {
    const p = parseFlags('touch', args, 'c')
    if (p.error) return err(...p.error)
    if (!p.rest.length) return err('touch: missing file operand')
    const out = []
    for (const a of p.rest) {
      const abs = absOf(sh, a)
      const node = getNode(sh.fs, abs)
      if (node) {
        node.mtime = stamp(sh)
        continue
      }
      if (p.flags.has('c')) continue
      const { dir, name } = splitPath(abs)
      const parent = getNode(sh.fs, dir)
      if (!parent || parent.type !== 'dir' || !name) {
        out.push(`touch: cannot touch '${a}': No such file or directory`)
        continue
      }
      if (!canWrite(parent)) {
        out.push(`touch: cannot touch '${a}': Permission denied`)
        continue
      }
      const t = stamp(sh)
      parent.children[name] = newFile(sh.fs, '', { mtime: t })
      touchParent(parent, t)
    }
    return { out }
  },

  mkdir: (sh, args) => {
    const p = parseFlags('mkdir', args, 'pv', { '--parents': 'p', '--verbose': 'v' })
    if (p.error) return err(...p.error)
    if (!p.rest.length) return err('mkdir: missing operand')
    const out = []
    for (const a of p.rest) {
      const abs = absOf(sh, a)
      const have = getNode(sh.fs, abs)
      if (have) {
        if (!p.flags.has('p') || have.type !== 'dir') out.push(`mkdir: cannot create directory '${a}': File exists`)
        continue
      }
      const parts = abs.split('/').filter(Boolean)
      const plain = !a.split('/').includes('..') && !a.split('/').includes('.')
      const argParts = a.split('/').filter(Boolean)
      const shownAt = (k) => (plain && argParts.length === parts.length ? (a.startsWith('/') ? '/' : '') + argParts.slice(0, k + 1).join('/') : '/' + parts.slice(0, k + 1).join('/'))
      let node = sh.fs
      let cur = ''
      for (let k = 0; k < parts.length; k++) {
        cur += '/' + parts[k]
        let child = getNode(sh.fs, cur)
        if (!child) {
          const last = k === parts.length - 1
          if (!last && !p.flags.has('p')) {
            out.push(`mkdir: cannot create directory '${a}': No such file or directory`)
            break
          }
          if (!canWrite(node)) {
            out.push(`mkdir: cannot create directory '${a}': Permission denied`)
            break
          }
          const t = stamp(sh)
          child = newDir(sh.fs, { mtime: t })
          node.children[parts[k]] = child
          touchParent(node, t)
          if (p.flags.has('v')) out.push(`mkdir: created directory '${shownAt(k)}'`)
        }
        node = child
      }
    }
    return { out }
  },

  rmdir: (sh, args) => {
    if (!args.length) return err('rmdir: missing operand')
    const out = []
    for (const a of args) {
      const abs = absOf(sh, a)
      const node = getNode(sh.fs, abs, false)
      if (!node) out.push(`rmdir: failed to remove '${a}': No such file or directory`)
      else if (node.type !== 'dir') out.push(`rmdir: failed to remove '${a}': Not a directory`)
      else if (Object.keys(node.children).length) out.push(`rmdir: failed to remove '${a}': Directory not empty`)
      else {
        const { dir, name } = splitPath(abs)
        const parent = getNode(sh.fs, dir)
        if (!parent || !canWrite(parent)) out.push(`rmdir: failed to remove '${a}': Permission denied`)
        else {
          delete parent.children[name]
          touchParent(parent, stamp(sh))
        }
      }
    }
    return { out }
  },

  cp: (sh, args) => {
    const p = parseFlags('cp', args, 'rRvnfpa', { '--recursive': 'r', '--verbose': 'v', '--no-clobber': 'n' })
    if (p.error) return err(...p.error)
    if (!p.rest.length) return err('cp: missing file operand')
    if (p.rest.length === 1) return err(`cp: missing destination file operand after '${p.rest[0]}'`)
    const recursive = p.flags.has('r') || p.flags.has('R') || p.flags.has('a')
    const destArg = p.rest[p.rest.length - 1]
    const srcs = p.rest.slice(0, -1)
    const destAbs = absOf(sh, destArg)
    const destNode = getNode(sh.fs, destAbs)
    const destIsDir = !!destNode && destNode.type === 'dir'
    if (srcs.length > 1 && !destIsDir) return err(`cp: target '${destArg}' is not a directory`)
    const out = []
    for (const src of srcs) {
      const srcAbs = absOf(sh, src)
      const srcNode = getNode(sh.fs, srcAbs)
      if (!srcNode) {
        out.push(`cp: cannot stat '${src}': No such file or directory`)
        continue
      }
      if (srcNode.type === 'dir' && !recursive) {
        out.push(`cp: -r not specified; omitting directory '${src}'`)
        continue
      }
      if (srcNode.type === 'file' && !canRead(srcNode)) {
        out.push(`cp: cannot open '${src}' for reading: Permission denied`)
        continue
      }
      const name = baseName(srcAbs)
      const tgtAbs = destIsDir ? normalize(destAbs + '/' + name) : destAbs
      const shown = destIsDir ? joinShown(destArg, name) : destArg
      const existing = getNode(sh.fs, tgtAbs)
      if (existing && existing === srcNode) {
        out.push(`cp: '${src}' and '${shown}' are the same file`)
        continue
      }
      if (srcNode.type === 'dir' && (tgtAbs === srcAbs || tgtAbs.startsWith(srcAbs + '/'))) {
        out.push(`cp: cannot copy a directory, '${src}', into itself, '${shown}'`)
        continue
      }
      const { dir, name: tname } = splitPath(tgtAbs)
      const parent = getNode(sh.fs, dir)
      if (!parent || parent.type !== 'dir') {
        out.push(`cp: cannot create ${srcNode.type === 'dir' ? 'directory' : 'regular file'} '${shown}': No such file or directory`)
        continue
      }
      if (existing && existing.type === 'dir' && srcNode.type !== 'dir') {
        out.push(`cp: cannot overwrite directory '${shown}' with non-directory`)
        continue
      }
      if (existing && existing.type !== 'dir' && srcNode.type === 'dir') {
        out.push(`cp: cannot overwrite non-directory '${shown}' with directory '${src}'`)
        continue
      }
      if (existing && p.flags.has('n')) continue
      if (!canWrite(parent) || (existing && existing.type === 'file' && !canWrite(existing))) {
        out.push(`cp: cannot create ${srcNode.type === 'dir' ? 'directory' : 'regular file'} '${shown}': Permission denied`)
        continue
      }
      const t = stamp(sh)
      if (existing && existing.type === 'file') {
        // overwrite in place: the inode (and any hard links) stay
        Object.assign(existing, { content: srcNode.content, size: srcNode.size, mtime: t, binary: srcNode.binary, archive: srcNode.archive, lines: srcNode.lines, words: srcNode.words, sample: srcNode.sample })
      } else if (existing && existing.type === 'dir') {
        for (const [k, v] of Object.entries(srcNode.children)) existing.children[k] = cloneNode(sh.fs, v, t)
        existing.mtime = t
      } else {
        parent.children[tname] = cloneNode(sh.fs, srcNode, t)
      }
      touchParent(parent, t)
      if (p.flags.has('v')) {
        const walk = (node, from, to) => {
          out.push(`'${from}' -> '${to}'`)
          if (node.type === 'dir') for (const n of sortedNames(node)) walk(node.children[n], from + '/' + n, to + '/' + n)
        }
        walk(srcNode, src.replace(/\/+$/, ''), shown.replace(/\/+$/, ''))
      }
    }
    return { out }
  },

  mv: (sh, args) => {
    const p = parseFlags('mv', args, 'vnf', { '--verbose': 'v', '--no-clobber': 'n' })
    if (p.error) return err(...p.error)
    if (!p.rest.length) return err('mv: missing file operand')
    if (p.rest.length === 1) return err(`mv: missing destination file operand after '${p.rest[0]}'`)
    const destArg = p.rest[p.rest.length - 1]
    const srcs = p.rest.slice(0, -1)
    const destAbs = absOf(sh, destArg)
    const destNode = getNode(sh.fs, destAbs)
    const destIsDir = !!destNode && destNode.type === 'dir'
    if (srcs.length > 1 && !destIsDir) return err(`mv: target '${destArg}' is not a directory`)
    const out = []
    for (const src of srcs) {
      const srcAbs = absOf(sh, src)
      const srcNode = getNode(sh.fs, srcAbs, false)
      if (!srcNode || srcAbs === '/') {
        out.push(`mv: cannot stat '${src}': No such file or directory`)
        continue
      }
      const name = baseName(srcAbs)
      const tgtAbs = destIsDir ? normalize(destAbs + '/' + name) : destAbs
      const shown = destIsDir ? joinShown(destArg, name) : destArg
      const existing = getNode(sh.fs, tgtAbs, false)
      if (tgtAbs === srcAbs || (existing && existing === srcNode)) {
        out.push(`mv: '${src}' and '${shown}' are the same file`)
        continue
      }
      if (srcNode.type === 'dir' && tgtAbs.startsWith(srcAbs + '/')) {
        out.push(`mv: cannot move '${src}' to a subdirectory of itself, '${shown}'`)
        continue
      }
      const { dir: tdir, name: tname } = splitPath(tgtAbs)
      const { dir: sdir, name: sname } = splitPath(srcAbs)
      const tparent = getNode(sh.fs, tdir)
      const sparent = getNode(sh.fs, sdir)
      if (!tparent || tparent.type !== 'dir') {
        out.push(`mv: cannot move '${src}' to '${shown}': No such file or directory`)
        continue
      }
      if (!canWrite(tparent) || !canWrite(sparent)) {
        out.push(`mv: cannot move '${src}' to '${shown}': Permission denied`)
        continue
      }
      if (existing) {
        if (p.flags.has('n')) continue
        if (existing.type === 'dir' && srcNode.type !== 'dir') {
          out.push(`mv: cannot overwrite directory '${shown}' with non-directory`)
          continue
        }
        if (existing.type !== 'dir' && srcNode.type === 'dir') {
          out.push(`mv: cannot overwrite non-directory '${shown}' with directory '${src}'`)
          continue
        }
        if (existing.type === 'dir' && Object.keys(existing.children).length) {
          out.push(`mv: cannot move '${src}' to '${shown}': Directory not empty`)
          continue
        }
      }
      const t = stamp(sh)
      delete sparent.children[sname]
      tparent.children[tname] = srcNode
      touchParent(sparent, t)
      touchParent(tparent, t)
      if (p.flags.has('v')) out.push(`renamed '${src}' -> '${shown}'`)
    }
    return { out }
  },

  rm: (sh, args) => {
    const p = parseFlags('rm', args, 'rRfvdi', { '--recursive': 'r', '--force': 'f', '--verbose': 'v' })
    if (p.error) return err(...p.error)
    if (p.flags.has('i')) return err('rm: interactive mode (-i) asks questions, which this practice shell does not simulate')
    const force = p.flags.has('f')
    if (!p.rest.length) return force ? { out: [] } : err('rm: missing operand', "Try 'rm --help' for more information.")
    const recursive = p.flags.has('r') || p.flags.has('R')
    const verbose = p.flags.has('v')
    const out = []
    const t = stamp(sh)
    const release = (node, path) => {
      if (node.type === 'dir') {
        for (const n of sortedNames(node)) release(node.children[n], path + '/' + n)
        if (verbose) out.push(`removed directory '${path}'`)
      } else {
        if ((node.nlink ?? 1) > 1) node.nlink--
        if (verbose) out.push(`removed '${path}'`)
      }
    }
    for (const a of p.rest) {
      const abs = absOf(sh, a)
      if (/(^|\/)\.\.?$/.test(a)) {
        out.push(`rm: refusing to remove '.' or '..' directory: skipping '${a}'`)
        continue
      }
      if (abs === '/') {
        if (recursive) out.push("rm: it is dangerous to operate recursively on '/'", 'rm: use --no-preserve-root to override this failsafe')
        else out.push("rm: cannot remove '/': Is a directory")
        continue
      }
      const node = getNode(sh.fs, abs, false)
      if (!node) {
        if (!force) out.push(`rm: cannot remove '${a}': No such file or directory`)
        continue
      }
      if (node.type === 'dir' && !recursive) {
        if (p.flags.has('d')) {
          if (Object.keys(node.children).length) {
            out.push(`rm: cannot remove '${a}': Directory not empty`)
            continue
          }
        } else {
          out.push(`rm: cannot remove '${a}': Is a directory`)
          continue
        }
      }
      const { dir, name } = splitPath(abs)
      const parent = getNode(sh.fs, dir)
      if (!parent || !canWrite(parent)) {
        out.push(`rm: cannot remove '${a}': Permission denied`)
        continue
      }
      release(node, a.replace(/\/+$/, ''))
      delete parent.children[name]
      touchParent(parent, t)
    }
    return { out }
  },

  ln: (sh, args) => {
    const p = parseFlags('ln', args, 'sfv', { '--symbolic': 's', '--force': 'f', '--verbose': 'v' })
    if (p.error) return err(...p.error)
    if (!p.rest.length) return err('ln: missing file operand', "Try 'ln --help' for more information.")
    const sym = p.flags.has('s')
    const kind = sym ? 'symbolic' : 'hard'
    let specs
    if (p.rest.length === 1) specs = [{ target: p.rest[0], link: baseName(p.rest[0]) }]
    else {
      const dest = p.rest[p.rest.length - 1]
      const srcs = p.rest.slice(0, -1)
      const destNode = getNode(sh.fs, absOf(sh, dest))
      const isDir = !!destNode && destNode.type === 'dir'
      if (srcs.length > 1 && !isDir) return err(`ln: target '${dest}' is not a directory`)
      specs = srcs.map((target) => ({ target, link: isDir ? joinShown(dest, baseName(target)) : dest }))
    }
    const out = []
    for (const s of specs) {
      const abs = absOf(sh, s.link)
      const { dir, name } = splitPath(abs)
      const parent = getNode(sh.fs, dir)
      if (!parent || parent.type !== 'dir' || !name) {
        out.push(`ln: failed to create ${kind} link '${s.link}': No such file or directory`)
        continue
      }
      if (parent.children[name] && !p.flags.has('f')) {
        out.push(`ln: failed to create ${kind} link '${s.link}': File exists`)
        continue
      }
      if (!canWrite(parent)) {
        out.push(`ln: failed to create ${kind} link '${s.link}': Permission denied`)
        continue
      }
      const t = stamp(sh)
      if (sym) {
        parent.children[name] = newLink(sh.fs, s.target, { mtime: t })
      } else {
        const tn = getNode(sh.fs, absOf(sh, s.target), false)
        if (!tn) {
          out.push(`ln: failed to access '${s.target}': No such file or directory`)
          continue
        }
        if (tn.type === 'dir') {
          out.push(`ln: ${s.target}: hard link not allowed for directory`)
          continue
        }
        tn.nlink = (tn.nlink ?? 1) + 1
        parent.children[name] = tn
      }
      touchParent(parent, t)
      if (p.flags.has('v')) out.push(sym ? `'${s.link}' -> '${s.target}'` : `'${s.link}' => '${s.target}'`)
    }
    return { out }
  },

  tar: (sh, args) => tarCommand(sh, args),
  gzip: (sh, args) => gzipCommand(sh, args, false),
  gunzip: (sh, args) => gzipCommand(sh, args, true),
  zip: (sh, args) => zipCommand(sh, args),
  unzip: (sh, args) => unzipCommand(sh, args),
}

