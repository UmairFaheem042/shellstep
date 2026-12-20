// Who is running the current command? The shell sets this at the start of every
// command line (and `sudo` swaps it for one command), so permission checks and new
// file ownership/modes can read it without passing the shell around.
// It has no imports, so fs.js, util.js and the command files can all use it.

const state = { name: 'dev', group: 'dev', groups: ['dev', 'sudo'], umask: 0o022 }

export const setIdentity = (next) => Object.assign(state, next)
export const getIdentity = () => state
export const isRoot = () => state.name === 'root'

const triple = (n) => (n & 4 ? 'r' : '-') + (n & 2 ? 'w' : '-') + (n & 1 ? 'x' : '-')

// 0o755 -> 'rwxr-xr-x' (a leading 0o1000 adds the sticky bit)
export function modeFromOctal(o) {
  let s = triple((o >> 6) & 7) + triple((o >> 3) & 7) + triple(o & 7)
  if (o & 0o1000) s = s.slice(0, 8) + (s[8] === 'x' ? 't' : 'T')
  return s
}

// 'rwxr-xr-x' -> 0o755
export function octalFromMode(mode) {
  const bits = (s) => (s[0] === 'r' ? 4 : 0) + (s[1] === 'w' ? 2 : 0) + (/[xt]/.test(s[2]) ? 1 : 0)
  return (/[tT]/.test(mode[8]) ? 0o1000 : 0) + (bits(mode.slice(0, 3)) << 6) + (bits(mode.slice(3, 6)) << 3) + bits(mode.slice(6, 9))
}

export const octalString = (mode) => octalFromMode(mode).toString(8).padStart(4, '0')

// the mode a brand-new file (666) or directory (777) gets, after the umask
export const defaultMode = (isDir) => modeFromOctal((isDir ? 0o777 : 0o666) & ~state.umask & 0o777)
