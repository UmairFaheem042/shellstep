export const HOME = '/home/dev'

const MONTHS_UNUSED = null // (dates are formatted in shell.js)

export const cmpName = (a, b) => {
  const ha = a.startsWith('.')
  const hb = b.startsWith('.')
  if (ha !== hb) return ha ? -1 : 1
  return a.toLowerCase().localeCompare(b.toLowerCase())
}

const d = (children = {}, o = {}) => ({
  type: 'dir',
  children,
  size: 4096,
  mode: 'rwxr-xr-x',
  owner: 'dev',
  group: 'dev',
  mtime: '2026-11-02 08:15',
  ...o,
})

const f = (content = '', o = {}) => ({
  type: 'file',
  content,
  size: content.length,
  mode: 'rw-r--r--',
  owner: 'dev',
  group: 'dev',
  mtime: '2026-11-02 08:15',
  ...o,
})

const R = { owner: 'root', group: 'root' }
const bin = (size) => f('', { ...R, mode: 'rwxr-xr-x', size, binary: true })

export function createFs() {
  return d(
    {
      bin: d({ bash: bin(1446024), cat: bin(35000), ls: bin(138208), pwd: bin(35000) }, R),
      boot: d({ vmlinuz: f('', { ...R, size: 14500000, binary: true }) }, R),
      dev: d({ null: f('', { ...R, mode: 'rw-rw-rw-' }), tty: f('', { ...R, mode: 'rw-rw-rw-' }) }, R),
      etc: d(
        {
          hostname: f('linux\n', R),
          hosts: f('127.0.0.1 localhost\n127.0.1.1 linux\n', R),
          nginx: d(
            {
              'mime.types': f('types {\n  text/html html;\n}\n', R),
              'nginx.conf': f('worker_processes auto;\n', R),
            },
            R
          ),
          'os-release': f('PRETTY_NAME="Ubuntu 24.04 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"\nID=ubuntu\n', R),
          passwd: f('root:x:0:0:root:/root:/bin/bash\ndev:x:1000:1000:dev:/home/dev:/bin/bash\n', R),
        },
        R
      ),
      home: d(
        {
          dev: d({
            '.bashrc': f('# ~/.bashrc: executed by bash for non-login shells.\n', { size: 3771 }),
            '.config': d({}),
            '.profile': f('# ~/.profile: executed by the login shell.\n', { size: 807 }),
            Documents: d(
              {
                'budget.xlsx': f('', { size: 24576, binary: true, mtime: '2026-11-20 18:02' }),
                'resume.pdf': f('', { size: 184320, binary: true, mtime: '2026-12-01 10:30' }),
              },
              { mtime: '2026-12-01 10:30' }
            ),
            Downloads: d(
              {
                'photo.jpg': f('', { size: 2516582, binary: true, mtime: '2026-12-05 14:20' }),
                'report.pdf': f('', { size: 1153433, binary: true, mtime: '2026-12-08 11:05' }),
                'setup.tar.gz': f('', { size: 5242880, binary: true, mtime: '2026-12-09 17:45' }),
              },
              { mtime: '2026-12-09 17:45' }
            ),
            'notes.txt': f('Linux notes\n- pwd shows where you are\n- cd changes directory\n- ls lists files\n', {
              mtime: '2026-12-12 21:10',
            }),
            projects: d(
              {
                scripts: d(
                  {
                    'backup.sh': f('#!/bin/bash\necho "backing up"\n', { mode: 'rwxr-xr-x', mtime: '2026-12-02 09:40' }),
                    'deploy.sh': f('#!/bin/bash\necho "deploying"\n', { mode: 'rwxr-xr-x', mtime: '2026-12-03 13:15' }),
                  },
                  { mtime: '2026-12-03 13:15' }
                ),
                webapp: d(
                  {
                    '.gitignore': f('node_modules\n', { mtime: '2026-12-04 10:00' }),
                    'package.json': f('{ "name": "webapp" }\n', { mtime: '2026-12-04 10:00' }),
                    'README.md': f('# webapp\n', { mtime: '2026-12-04 10:05' }),
                    src: d(
                      {
                        'app.js': f('console.log("app")\n', { mtime: '2026-12-06 15:30' }),
                        'index.js': f('console.log("hi")\n', { mtime: '2026-12-06 15:45' }),
                      },
                      { mtime: '2026-12-06 15:45' }
                    ),
                  },
                  { mtime: '2026-12-06 16:00' }
                ),
              },
              { mtime: '2026-12-06 16:00' }
            ),
            'todo.md': f('# Todo\n- [ ] finish the Linux course\n', { mtime: '2026-12-11 09:00' }),
          }),
        },
        R
      ),
      lib: d({ 'libc.so.6': f('', { ...R, mode: 'rwxr-xr-x', size: 2125328, binary: true }) }, R),
      proc: d({ cpuinfo: f('', { ...R, size: 0 }), meminfo: f('', { ...R, size: 0 }) }, R),
      root: d({}, { ...R, mode: 'rwx------', deny: true }),
      tmp: d({}, { ...R, mode: 'rwxrwxrwt' }),
      usr: d({ bin: d({}, R), lib: d({}, R), share: d({}, R) }, R),
      var: d(
        {
          log: d(
            {
              'auth.log': f('Dec 12 09:01:11 linux sshd[812]: Accepted publickey for dev\n', R),
              nginx: d(
                {
                  'access.log': f('127.0.0.1 - - "GET / HTTP/1.1" 200 612\n', R),
                  'error.log': f('', R),
                },
                R
              ),
              syslog: f('Dec 12 09:00:01 linux systemd[1]: Started Daily apt download.\n', R),
            },
            R
          ),
        },
        R
      ),
    },
    R
  )
}

/* ---------- path helpers ---------- */

export function normalize(path) {
  const out = []
  for (const part of path.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return '/' + out.join('/')
}

export function resolve(cwd, p) {
  if (p === '~') p = HOME
  else if (p.startsWith('~/')) p = HOME + p.slice(1)
  return normalize(p.startsWith('/') ? p : cwd + '/' + p)
}

export function getNode(root, abs) {
  let node = root
  for (const part of abs.split('/').filter(Boolean)) {
    if (node.type !== 'dir' || !node.children[part]) return null
    node = node.children[part]
  }
  return node
}

export const toDisplay = (abs) =>
  abs === HOME ? '~' : abs.startsWith(HOME + '/') ? '~' + abs.slice(HOME.length) : abs