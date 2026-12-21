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
  sudo: 'run one command as root',
  su: 'switch to another user',
  exit: 'leave the su session',
  chmod: 'change who may read, write or run',
  chown: 'change the owner and group',
  umask: 'show or set the default permission mask',
  passwd: 'change a password',
  useradd: 'create a new user',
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
  ps: 'list running processes',
  top: 'show the busiest processes',
  kill: 'send a signal to a process',
  sleep: 'wait for some seconds',
  jobs: 'list background jobs',
  bg: 'resume a job in the background',
  fg: 'bring a job to the foreground',
  systemctl: 'control systemd services',
  journalctl: 'read the system logs',
  df: 'show free space on each disk',
  du: 'show the space a folder uses',
  free: 'show memory use',
  uptime: 'show uptime and load',
  vmstat: 'show CPU, memory and I/O',
  crontab: 'edit the list of timed jobs',
  at: 'run a command once, later',
  atq: 'list the waiting at jobs',
  atrm: 'cancel an at job',
  apt: 'install and update software',
  'apt-get': 'install and update software (script-friendly)',
  dpkg: 'list the installed packages',
  dnf: 'install and update software (Fedora and RHEL)',
  mount: 'attach a disk to a folder',
  umount: 'detach a disk from its folder',
  lsblk: 'list disks and partitions',
  export: 'pass a variable on to programs you start',
  unset: 'forget a variable',
  env: 'show the exported variables',
  printenv: 'print environment variables',
  alias: 'give a command a short name',
  unalias: 'remove a short name',
  source: 'run a file in this shell',
  '.': 'run a file in this shell',
  type: 'say how a name would be read',
  command: 'run or look up a command',
  exec: 'replace the shell',
  bash: 'start a shell',
  sh: 'start a plain shell',
  tee: 'write the input to a file and the screen',
  ip: 'show interfaces, addresses and routes',
  ping: 'check that a host answers',
  ss: 'list listening and connected sockets',
  curl: 'fetch a URL',
  ssh: 'log in to another machine',
  dig: 'ask DNS about a name',
  '=': 'set a shell variable',
}

// NAME=value is not a program: the shell stores it. Every hint table is looked up through this key
const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*=/
export const hintKey = (cmd) => (ASSIGN.test(cmd) ? '=' : cmd)

const BUILTIN = new Set(['cd', 'pwd', 'echo', 'help', 'clear', 'umask', 'exit', 'kill', 'jobs', 'bg', 'fg', 'export', 'unset', 'alias', 'unalias', 'source', '.', 'type', 'command', 'exec', '='])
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
  sort: { r: 'reverse', n: 'numeric sort', h: 'sizes like 4.0K and 2M', u: 'drop duplicates' },
  uniq: { c: 'show counts', d: 'repeated only', u: 'non-repeated only' },
  sed: { n: 'no auto-print' },
  cut: { d: 'the delimiter', f: 'which fields', c: 'which characters' },
  diff: { q: 'just say if they differ' },
  id: { u: 'user id only', g: 'group id only', G: 'all group ids', n: 'names, not numbers' },
  chmod: { R: 'recursive', v: 'verbose' },
  chown: { R: 'recursive', v: 'verbose' },
  umask: { S: 'show it as letters' },
  sudo: { u: 'run as this user' },
  useradd: { m: 'create the home folder', s: 'login shell', g: 'primary group', G: 'extra groups' },
  ps: { e: 'every process', A: 'every process', f: 'full format with the parent PID', u: 'only this user', p: 'only this PID', a: 'processes with a terminal' },
  top: { b: 'batch mode: plain text', n: 'number of snapshots', u: 'only this user', p: 'only this PID' },
  kill: { l: 'list the signal names', s: 'the signal to send' },
  jobs: { l: 'also show PIDs', p: 'PIDs only' },
  journalctl: { u: 'one service only', n: 'last N lines only', p: 'this level and worse', r: 'newest first', f: 'follow new lines', b: 'since the last boot' },
  df: { h: 'human-readable sizes', H: 'human sizes, powers of 1000', k: '1K blocks', m: '1M blocks', T: 'show the file system type', i: 'inodes instead of space', t: 'only this type', x: 'leave this type out' },
  du: { h: 'human-readable sizes', s: 'one total only', a: 'files too', c: 'grand total', d: 'how many levels deep', k: '1K blocks', m: '1M blocks', b: 'bytes' },
  free: { h: 'human-readable sizes', b: 'bytes', k: 'kibibytes', m: 'mebibytes', g: 'gibibytes', t: 'add a total line', w: 'wide: buffers and cache apart' },
  uptime: { p: 'pretty: only how long', s: 'since: when it started' },
  vmstat: { a: 'active and inactive memory', s: 'event counters', S: 'unit for the memory columns' },
  crontab: { l: 'list', r: 'remove', e: 'edit', u: 'whose crontab' },
  apt: { y: 'answer yes to every question' },
  'apt-get': { y: 'answer yes to every question' },
  dnf: { y: 'answer yes to every question' },
  dpkg: { l: 'list installed packages', s: 'show the status of one package' },
  mount: { a: 'everything in /etc/fstab', t: 'the file system type', o: 'mount options' },
  lsblk: { f: 'file system type, UUID and free space', l: 'a plain list, not a tree', n: 'no heading line', d: 'disks only', o: 'which columns' },
  export: { p: 'list what is exported', n: 'stop exporting' },
  command: { v: 'say what the name would run' },
  bash: { c: 'run this text as a command line' },
  sh: { c: 'run this text as a command line' },
  tee: { a: 'append, do not overwrite' },
  at: { f: 'read the commands from a file', l: 'list the waiting jobs', d: 'delete a job', c: 'show what a job runs' },
  ip: { br: 'brief: one line per interface', 4: 'IPv4 only', 6: 'IPv6 only' },
  ping: { c: 'how many packets to send', q: 'quiet: only the summary', W: 'seconds to wait for a reply' },
  ss: { t: 'TCP sockets', u: 'UDP sockets', l: 'listening sockets only', a: 'listening and connected', n: 'numbers, not names', p: 'which program owns it', 4: 'IPv4 only', 6: 'IPv6 only' },
  curl: { s: 'silent: no progress meter', S: 'still show errors', I: 'headers only', i: 'include the headers', L: 'follow redirects', v: 'verbose: show the request too', f: 'fail on HTTP errors', o: 'save to this file', O: 'save under the remote name', w: 'print this text afterwards' },
  ssh: { p: 'which port', l: 'log in as this user', V: 'show the version' },
  dig: { x: 'reverse lookup: address to name' },
}

const LONG_HINT = {
  '--now': 'also start or stop it right now',
  '--no-pager': 'print it all, without a pager',
  '-br': 'brief: one line per interface',
}

const SIGNAL_HINT = {
  TERM: 'TERM: ask politely to stop (the default)', 15: 'TERM: ask politely to stop (the default)',
  KILL: 'KILL: end it at once, cannot be ignored', 9: 'KILL: end it at once, cannot be ignored',
  HUP: 'HUP: hang up (many servers re-read their config)', 1: 'HUP: hang up (many servers re-read their config)',
  INT: 'INT: interrupt, the same as Ctrl+C', 2: 'INT: interrupt, the same as Ctrl+C',
  STOP: 'STOP: pause it (cannot be ignored)', 19: 'STOP: pause it (cannot be ignored)',
  CONT: 'CONT: carry on after a pause', 18: 'CONT: carry on after a pause',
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
  id: 'asks the kernel for the user and group ids of this process',
  chmod: 'asks the kernel to change the permission bits (only the owner or root may)',
  chown: 'asks the kernel to change the owner (only root may give a file away)',
  umask: 'the shell stores the mask and applies it to every file it creates after this',
  su: 'the shell starts a new session that runs as the other user',
  exit: 'the shell goes back to the session you were in before',
  passwd: 'asks the system to store a new password hash for the user',
  useradd: 'asks the system to add a line to /etc/passwd (only root may)',
  sudo: 'the kernel checks the sudo rules, then runs the command as root',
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
  ps: 'asks the kernel for its list of processes',
  top: 'asks the kernel for the CPU, memory and process figures',
  kill: 'asks the kernel to deliver the signal (only the owner of the process, or root, may)',
  sleep: 'asks the kernel to wake the program after the time has passed',
  systemctl: 'asks systemd, the first process on the machine, to act on the service',
  journalctl: 'asks the kernel to open the journal files',
  df: 'asks the kernel how full each mounted disk is',
  du: 'asks the kernel to walk the folders and add up their sizes',
  free: 'asks the kernel for its memory counters',
  uptime: 'asks the kernel how long it has been running and how busy it is',
  vmstat: 'asks the kernel for its CPU, memory and I/O counters',
  crontab: 'the crontab command stores your list where the cron daemon will read it',
  at: 'the at command stores the job where the atd daemon will find it',
  atq: 'asks the at queue which jobs are waiting',
  atrm: 'asks the at queue to drop the job',
  apt: 'asks the package system to fetch, unpack and register software (only root may)',
  'apt-get': 'asks the package system to fetch, unpack and register software (only root may)',
  dpkg: 'asks the package database what is installed',
  dnf: 'asks the package system to fetch, unpack and register software (only root may)',
  mount: 'asks the kernel to attach the file system on the disk to the folder (only root may)',
  umount: 'asks the kernel to detach the file system (it refuses while something is using it)',
  lsblk: 'asks the kernel for the block devices it knows about',
  env: 'prints the environment the shell passes on',
  printenv: 'prints the environment the shell passes on',
  bash: 'the shell starts another shell program, which sees only the exported variables',
  sh: 'the shell starts another shell program, which sees only the exported variables',
  tee: 'asks the kernel to open the file and write what came in on the pipe',
  ip: 'asks the kernel for its network interfaces, addresses and routing table',
  ping: 'asks the kernel to send an ICMP packet over the network and wait for the reply',
  ss: 'asks the kernel for its table of open network sockets',
  curl: 'asks the kernel to open a network connection to the server and send the request',
  ssh: 'asks the kernel to open a network connection to the ssh server on the other machine',
  dig: 'asks the kernel to send a DNS question over the network and wait for the answer',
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
  ps: 'the details of every process are read from /proc',
  top: 'the figures are read from /proc and added up',
  systemctl: 'the unit file and the service state are read; enable and disable add or remove a symlink',
  journalctl: 'the log lines are read from the journal on disk',
  df: 'the size and free space of every mounted file system are read',
  du: 'every file below is read and its size added up',
  free: 'the memory figures are read from /proc/meminfo',
  uptime: 'the boot time and the load are read from /proc',
  vmstat: 'the counters are read from /proc and shown as one line',
  crontab: 'your list of timed jobs is saved, and cron is told to read it again',
  at: 'the job and its commands are saved in the at queue',
  atq: 'the waiting jobs are read from the at queue',
  atrm: 'the job file is removed from the at queue',
  apt: 'the package files are written to disk and the list of installed packages changes',
  'apt-get': 'the package files are written to disk and the list of installed packages changes',
  dpkg: 'the list of installed packages is read from /var/lib/dpkg',
  dnf: 'the package files are written to disk and the list of installed packages changes',
  mount: 'the disk\u2019s files now appear inside the mount point (and what was there is hidden)',
  umount: 'the mount point shows its own files again',
  lsblk: 'the disks and partitions are read from /sys',
  env: 'nothing on disk: the environment lives in memory',
  printenv: 'nothing on disk: the environment lives in memory',
  tee: 'the file on disk is written, and the text is also printed',
  ip: 'nothing on disk: the answer comes from the kernel\u2019s live network tables',
  ping: 'nothing on disk: the answer comes back over the network',
  ss: 'nothing on disk: the answer comes from the kernel\u2019s live socket table',
  curl: 'the answer comes back over the network (with -o it is written to a file)',
  ssh: 'the answer comes back over the network',
  dig: 'the answer comes back over the network',
  whoami: 'the user name is looked up from the user id',
  id: 'the ids are looked up in the account files',
  chmod: 'the permission bits stored in the inode change: the data does not',
  chown: 'the owner and group stored in the inode change: the data does not',
  umask: 'nothing on disk changes yet: the mask only matters for files created later',
  su: 'the account is looked up in /etc/passwd',
  exit: 'nothing on disk changes',
  passwd: 'the new password hash is stored for the account',
  useradd: 'a new line is added to /etc/passwd, and a home folder with -m',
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
  let background = false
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
    if (cmd === 'sudo' && t === '-u') return true
    if (cmd === 'useradd' && (t === '-s' || t === '-g' || t === '-G')) return true
    if (cmd === 'journalctl' && (t === '-u' || t === '-n' || t === '-p')) return true
    if (cmd === 'top' && (t === '-n' || t === '-u' || t === '-p')) return true
    if (cmd === 'df' && (t === '-t' || t === '-x')) return true
    if (cmd === 'du' && t === '-d') return true
    if (cmd === 'vmstat' && t === '-S') return true
    if (cmd === 'crontab' && t === '-u') return true
    if (cmd === 'mount' && (t === '-t' || t === '-o')) return true
    if (cmd === 'lsblk' && t === '-o') return true
    if ((cmd === 'bash' || cmd === 'sh') && t === '-c') return true
    if (cmd === 'at' && t === '-f') return true
    if (cmd === 'ping' && (t === '-c' || t === '-W')) return true
    if (cmd === 'curl' && (t === '-o' || t === '-w')) return true
    if (cmd === 'ssh' && (t === '-p' || t === '-l')) return true
    if (cmd === 'dig' && t === '-x') return true
    if (cmd === 'ps' && (t === '-u' || t === '-p')) return true
    if (cmd === 'kill' && t === '-s') return true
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
    if (t === '&') {
      background = true // a trailing & sends the command to the background
      continue
    }
    if (t === '<') {
      input = items[i + 1] ?? ''
      i++
      continue
    }
    // after sudo's own -u USER, everything belongs to the command it runs: sudo ls -l
    const sudoInner = cmd === 'sudo' && roles.includes(null)
    // chmod -x file: a leading -x is a MODE, not an option
    const chmodMode = cmd === 'chmod' && !args.length && /^-[rwxXst]+$/.test(t)
    if (isOpt(t) && !sudoInner && !chmodMode) {
      options.push(t)
      if (cmd === 'tar') mode = mode || (t.match(/[cxt]/) || [null])[0]
      pending = takesValue(t) ? t : null
    } else {
      args.push(t)
      roles.push(pending)
      pending = null
    }
  }
  return { command: cmd, options, args, roles, redirect, input, errRedirect, background, mode }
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

// the command that really does the work: for `sudo -u bob ls`, that is ls
function workCommand(seg) {
  if (seg.command !== 'sudo') return seg.command
  const i = seg.roles.indexOf(null)
  return i >= 0 ? seg.args[i] : 'sudo'
}

// the furthest a whole line reaches: the deepest any of its segments goes
function lineReach(parts) {
  return Math.max(...parts.segments.map((s) => reachFor(workCommand(s), !!s.redirect || !!s.input || !!s.errRedirect)))
}

const joinSegments = (segments, connectors) =>
  segments.map((s, i) => (i ? ` ${connectors[i - 1]} ` : '') + s.command).join('')

// how far along terminal(0) > shell(1) > kernel(2) > filesystem(3) a command travels
export function reachFor(cmd, redirect = false) {
  if (cmd === 'clear') return 0
  if (cmd === 'sudo') return 2 // bare sudo: the kernel is asked to check the rules
  if (ASSIGN.test(cmd) || ['umask', 'exit', 'jobs', 'bg', 'fg', 'export', 'unset', 'alias', 'unalias', 'type', 'command'].includes(cmd)) return 1 // shell builtins: the shell changes its own state
  if (['kill', 'sleep'].includes(cmd)) return 2 // only the kernel is involved: no file is touched
  if (cmd.includes('/')) return 3 // ./script.sh: the file is read from disk to run it
  if (['cd', 'pwd'].includes(cmd) && !redirect) return cmd === 'cd' ? 2 : 1
  if (redirect) return 3
  if (['uname', 'whoami', 'id', 'hostname'].includes(cmd)) return 2
  if (['echo', 'help'].includes(cmd)) return 1
  if (cmd === 'tr') return 2
  if (['ip', 'ping', 'ss', 'curl', 'ssh', 'dig'].includes(cmd)) return 2 // the kernel talks to the network: no file is read
  if (!CMD_HINT[cmd]) return 1
  return 3
}

export function optionHint(cmd, opt) {
  if (opt === '--help') return 'show usage'
  if (cmd === 'kill') return SIGNAL_HINT[opt.slice(1).toUpperCase().replace(/^SIG/, '')] ?? FLAG_HINT.kill[opt.slice(1)] ?? 'a signal name or number'
  if (LONG_HINT[opt]) return LONG_HINT[opt]
  if (opt.startsWith('--')) return 'long option'
  if (/^-\d+$/.test(opt) && !['ip', 'ss', 'ping', 'curl'].includes(cmd)) return 'number of lines' // -4 and -6 pick IPv4 or IPv6 there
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
  if (role) {
    if (cmd === 'journalctl') return role === '-u' ? 'which service (unit)' : role === '-n' ? 'how many lines' : 'the priority level'
    if (cmd === 'top') return role === '-n' ? 'how many snapshots' : role === '-u' ? 'whose processes' : 'which PID'
    if (cmd === 'ps') return role === '-u' ? 'whose processes' : 'which PID'
    if (cmd === 'kill') return 'the signal name'
  }
  if (role) {
    if (cmd === 'df') return role === '-t' ? 'only this file system type' : 'leave this file system type out'
    if (cmd === 'du') return 'how many folder levels to show'
    if (cmd === 'vmstat') return 'the unit: k, K, m or M'
    if (cmd === 'crontab') return 'whose crontab (root only)'
    if (cmd === 'at') return 'the file that holds the commands'
    if (cmd === 'ping') return role === '-c' ? 'how many packets' : 'seconds to wait'
    if (cmd === 'curl') return role === '-o' ? 'the file to save into' : 'text to print afterwards, e.g. %{http_code}'
    if (cmd === 'ssh') return role === '-p' ? 'the port number' : 'the user to log in as'
    if (cmd === 'dig') return 'the address to look up'
  }
  if (cmd === 'ps') return 'a = every user, u = show the owner, x = include programs with no terminal'
  if (cmd === 'df') return 'show only the disk that holds this path'
  if (cmd === 'du') return 'the folder or file to measure'
  if (cmd === 'vmstat') return parts && parts.args.indexOf(arg) === 0 ? 'seconds between lines' : 'how many lines to print'
  if (cmd === 'crontab') return arg === '-' ? 'read the new crontab from the pipe' : 'a file that holds the new crontab'
  if (cmd === 'at') return 'when to run it, for example 17:30 or now + 2 hours'
  if (cmd === 'atrm') return 'the job number from atq'
  if (cmd === 'ip') return parts && parts.args.indexOf(arg) === 0 ? 'what to show: addr, link, route or neigh' : 'a name or address to narrow it down'
  if (cmd === 'ping') return 'the host to test: a name or an address'
  if (cmd === 'curl') return 'the URL to fetch'
  if (cmd === 'ssh') return parts && parts.args.indexOf(arg) === 0 ? 'who and where: user@host' : 'a command to run over there'
  if (cmd === 'dig') return arg.startsWith('@') ? 'which DNS server to ask' : arg.startsWith('+') ? 'a dig switch' : /^(A|AAAA|MX|NS|TXT|CNAME|SOA|PTR)$/i.test(arg) ? 'the record type' : 'the name to look up'
  if (cmd === 'kill') return arg.startsWith('%') ? 'a job number (not a PID)' : 'the process ID to signal'
  if (cmd === 'sleep') return 'how long to wait, in seconds'
  if (cmd === 'jobs' || cmd === 'bg' || cmd === 'fg') return 'which job (%1 is job number 1)'
  if (cmd === 'systemctl' && parts) return parts.args.indexOf(arg) === 0 ? 'what to do with the service' : 'the service (unit) name'
  if (cmd === 'sudo' && parts) return parts.roles[parts.args.indexOf(arg)] === '-u' ? 'who to run as' : parts.args[parts.roles.indexOf(null)] === arg ? 'the command to run as that user' : 'passed on to that command'
  if (cmd === 'su') return arg === '-' ? 'full login: also go to that user\'s home' : 'the user to become'
  if (cmd === 'chmod' && parts) return parts.args.indexOf(arg) === 0 ? 'the new permissions' : 'file to change'
  if (cmd === 'chown' && parts) return parts.args.indexOf(arg) === 0 ? 'new owner and group (owner:group)' : 'file to change'
  if (cmd === 'umask') return 'the mask: bits that new files will NOT get'
  if (cmd === 'useradd') return 'the new user name'
  if (cmd === 'passwd') return 'whose password to change'
  if (cmd === 'id') return 'whose ids to show'
  if (cmd.includes('/')) return 'the program is run directly, not found through PATH'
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

export function hopCaption(cmd, nodeId, parts = null, isErr = false) {
  const multi = parts && parts.segments && parts.segments.length > 1
  const hasPipe = multi && parts.connectors.includes('|')
  const last = multi ? parts.segments[parts.segments.length - 1] : null

  const viaSudo = !multi && parts?.command === 'sudo' && cmd !== 'sudo'

  if (nodeId === 'shell') {
    if (viaSudo) return 'bash starts sudo, which checks the rules and then runs the real command as root'
    if (cmd.includes('/')) return 'bash runs the file at that path directly. It only works if the file has the x (execute) permission'
    if (multi) return `bash runs each part in turn: ${joinSegments(parts.segments, parts.connectors)}`
    if (ASSIGN.test(cmd)) return 'the shell stores the variable in its own memory: no program is started. Use export to pass it on'
    if (!CMD_HINT[cmd]) {
      return isErr
        ? `bash searches your PATH for "${cmd}" and finds nothing`
        : `bash looks "${cmd}" up (an alias, or a program in one of the PATH folders) and runs what it finds`
    }
    return BUILTIN.has(cmd)
      ? `${cmd} is built into bash, so the shell runs it itself`
      : `bash finds the ${cmd} program and starts it`
  }
  if (nodeId === 'kernel') {
    if (viaSudo) return `sudo checks that you are allowed, then runs ${cmd} with root's powers`
    if (cmd.includes('/')) return 'the kernel checks the x permission before it will run the file'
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
      if (seg.background) plan.push({ kind: 'bg', j, si, ms: 600 })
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
  view.segViews = parts.segments.map(() => ({ cmdShown: false, optsShown: 0, argsShown: 0, redirShown: false, inputShown: false, opShown: false, bgShown: false }))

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
    else if (p.kind === 'bg') sv.bgShown = true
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

const ERROR_LINE = /^(bash|ls|cat|tree|uname|cd|head|tail|wc|sort|cp|mv|rm|mkdir|rmdir|touch|ln|tar|gzip|gunzip|zip|unzip|stat|file|readlink|less|man|sudo|grep|find|locate|which|whereis|chmod|chown|umask|su|passwd|useradd|id|top|sleep|systemctl|journalctl|df|du|free|uptime|vmstat|crontab|at|apt|apt-get|dpkg|dnf|mount|umount|lsblk|env|tee|exec|dpkg-query|ip|ping|ss|curl|ssh|dig): |: (No such file or directory|Permission denied|Operation not permitted|Is a directory|Not a directory|File exists|Directory not empty|Interactive authentication required\.)$| is not in the sudoers file\.$|^No manual entry|^\s*zip (error|warning)|^(Failed to |Job for |Unit \S+ could not be found|Unknown command verb|Too few arguments|error: (unsupported|process ID|user name))|^(no crontab for |Cannot find jobid |Garbled time$|errors in crontab file)|^"[^"]*":\d+: bad |^[EW]: |^(No match for argument: |Error: (This command|Unable to find|No matching|Need a|The operation)|Operation aborted\.|(Object|Option|Device) "|RTNETLINK answers: |Warning: Failed to |kex_exchange_identification: |Permission denied, please try again\.$)|: Permission denied \(\S+\)\.$/
export const isErrorLine = (line) => typeof line === 'string' && ERROR_LINE.test(line)

// su prints its Password: prompt first, so a failed su starts with a line that is not an error
export const isErrorOutput = (out = []) => isErrorLine(out[0]) || (out[0] === 'Password: ' && isErrorLine(out[1]))

const OP_CAPTION = {
  '|': "A pipe sends this command's output straight into the next command",
  '&&': 'This only runs if the command before it just succeeded',
  ';': 'A semicolon just means: run this next, either way',
}

export function captionFor(view, isErr) {
  const k = view.phase.kind
  const si = view.phase.si ?? 0
  const seg = view.parts?.segments?.[si]
  const cmd = seg ? workCommand(seg) : view.parts?.command
  if (k === 'op') return OP_CAPTION[view.phase.op] ?? 'Connects this command to the next one'
  if (k === 'cmd') return si > 0 ? 'The next command in the line' : 'The command: which program to run'
  if (k === 'opt') return 'An option starts with a dash and switches a behaviour on'
  if (k === 'arg') return 'An argument says what the command works on'
  if (k === 'input') return 'A redirect feeds a file in as input, instead of typing it'
  if (k === 'redir') return 'A redirect sends the output into a file instead of the screen'
  if (k === 'bg') return 'A & at the end runs the command in the background, so the prompt comes straight back'
  if (k === 'enter') return 'Enter sends the whole line to the shell'
  if (k === 'hop') return hopCaption(cmd, NODE_IDS[view.phase.node], view.parts, isErr)
  if (k === 'back') return isErr ? 'The error message travels back to the terminal' : 'The result travels back to the terminal'
  if (k === 'out' || k === 'done') {
    if (!view.parts) return 'Read the explanation on the right'
    return view.parts.redirect && !isErr ? 'Nothing is printed: the output went into the file' : 'Back at your prompt (a quiet command prints nothing)'
  }
  return ''
}

// "commands you saw in this lesson" for the Recap step
export function recapChips(steps, limit = 12) {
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
  return out.slice(0, limit)
}
