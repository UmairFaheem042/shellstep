import { defaultMode, getIdentity } from './identity'

export const HOME = '/home/dev'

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
const lnk = (target, o = {}) => ({ type: 'link', target, size: target.length, mode: 'rwxrwxrwx', owner: 'root', group: 'root', mtime: '2026-12-02 09:00', ...o })
const bin = (size) => f('', { ...R, mode: 'rwxr-xr-x', size, binary: true })
const man = () => f('', { ...R, size: 2200, binary: true })

// every command below is a plain program somewhere on disk: /usr/bin holds most of them
// (bash, cat, ls and pwd already live in /bin above). which/whereis/locate read this
// real layout instead of a separate hardcoded table.
const USR_BIN_NAMES = [
  'tree', 'echo', 'whoami', 'hostname', 'id', 'uname', 'clear', 'man',
  'less', 'head', 'tail', 'wc', 'sort', 'file', 'stat', 'touch',
  'mkdir', 'rmdir', 'cp', 'mv', 'rm', 'ln', 'readlink',
  'tar', 'gzip', 'gunzip', 'zip', 'unzip',
  'grep', 'find', 'locate', 'which', 'whereis',
  'nano', 'vim', 'uniq', 'cut', 'tr', 'sed', 'awk', 'diff',
  'chmod', 'chown', 'sudo', 'su', 'passwd',
]
const MAN_PAGE_NAMES = ['bash', 'cat', 'ls', 'pwd', ...USR_BIN_NAMES]
// added with the processes and services lessons; they get fixed inode numbers (see createFs)
const SVC_BIN_NAMES = ['ps', 'top', 'kill', 'sleep', 'systemctl', 'journalctl']
// added with the monitoring and scheduling lessons; their inode numbers count up from 131600 (see createFs)
const MON_BIN_NAMES = ['df', 'du', 'free', 'uptime', 'vmstat', 'crontab', 'at', 'atq', 'atrm']
// added with the package, disk and shell-configuration lessons; their inode numbers count up from 131700 (see createFs)
const SETUP_BIN_NAMES = ['apt', 'apt-get', 'dpkg', 'dnf', 'mount', 'umount', 'lsblk', 'env', 'printenv', 'tee']
// added with the network lesson; their inode numbers count up from 131800 (see createFs)
const NET_BIN_NAMES = ['ip', 'ping', 'ss', 'curl', 'ssh', 'dig']

// the one config file the disks lesson needs. UUIDs match the lsblk table in setupops.js
const FSTAB = [
  '# /etc/fstab: static file system information.',
  '#',
  "# Use 'blkid' to print the universally unique identifier for a",
  '# device; this may be used with UUID= as a more robust way to name devices',
  '# that works even if disks are added and removed. See fstab(5).',
  '#',
  '# <file system>                           <mount point>  <type>  <options>          <dump>  <pass>',
  '# / was on /dev/sda2 during installation',
  'UUID=c1b7e1f0-5d3a-4b1e-9a7e-2f6d8c4b0a11 /              ext4    errors=remount-ro  0       1',
  '# /boot/efi was on /dev/sda1 during installation',
  'UUID=3A2B-91C4                            /boot/efi      vfat    umask=0077         0       1',
  '',
].join('\n')

export const APP_LOG = [
  '2026-12-14 08:00:01 INFO  server started on port 8080',
  '2026-12-14 08:00:02 INFO  connected to database',
  '2026-12-14 08:05:13 INFO  GET /api/users 200 12ms',
  '2026-12-14 08:05:44 INFO  GET /api/orders 200 31ms',
  '2026-12-14 08:12:09 WARN  slow query: orders took 1480ms',
  '2026-12-14 08:20:31 INFO  POST /api/login 200 45ms',
  '2026-12-14 08:31:57 ERROR payment service timeout after 5000ms',
  '2026-12-14 08:32:02 INFO  retrying payment request (1/3)',
  '2026-12-14 08:32:04 INFO  payment request succeeded',
  '2026-12-14 08:45:18 INFO  GET /api/users 200 9ms',
  '2026-12-14 09:02:40 WARN  disk usage at 81%',
  '2026-12-14 09:10:05 INFO  GET /health 200 2ms',
].join('\n') + '\n'

const ACCESS_SAMPLE = [
  '10.0.0.5 - - [14/Dec/2026:08:00:01 +0000] "GET / HTTP/1.1" 200 612',
  '10.0.0.5 - - [14/Dec/2026:08:00:01 +0000] "GET /app.css HTTP/1.1" 200 4096',
  '10.0.0.9 - - [14/Dec/2026:08:00:03 +0000] "GET /api/users HTTP/1.1" 200 1530',
  '10.0.0.7 - - [14/Dec/2026:08:00:04 +0000] "POST /api/login HTTP/1.1" 200 88',
  '10.0.0.9 - - [14/Dec/2026:08:00:06 +0000] "GET /missing HTTP/1.1" 404 153',
].join('\n') + '\n'

const SETUP_ITEMS = () => [
  { path: 'setup/', node: d({}, { mtime: '2026-12-09 17:40' }) },
  { path: 'setup/README.txt', node: f('Run install.sh to set up the app.\n', { mtime: '2026-12-09 17:38' }) },
  { path: 'setup/config/', node: d({}, { mtime: '2026-12-09 17:39' }) },
  { path: 'setup/config/app.conf', node: f('port=8080\nmode=production\n', { mtime: '2026-12-09 17:39' }) },
  { path: 'setup/install.sh', node: f('#!/bin/bash\necho installing\n', { mode: 'rwxr-xr-x', mtime: '2026-12-09 17:40' }) },
]

function assignInos(root) {
  let n = 131100
  const walk = (node) => {
    if (node.ino === undefined) node.ino = n++
    if (node.type === 'dir') for (const k of Object.keys(node.children)) walk(node.children[k])
  }
  walk(root)
  root.nextIno = n
}

// systemd unit files used by the services lesson
const UNIT_NGINX = [
  '[Unit]',
  'Description=A high performance web server and a reverse proxy server',
  'Documentation=man:nginx(8)',
  'After=network.target',
  '',
  '[Service]',
  'Type=forking',
  'ExecStartPre=/usr/sbin/nginx -t -q -g "daemon on; master_process on;"',
  'ExecStart=/usr/sbin/nginx -g "daemon on; master_process on;"',
  'ExecReload=/usr/sbin/nginx -g "daemon on; master_process on;" -s reload',
  '',
  '[Install]',
  'WantedBy=multi-user.target',
  '',
].join('\n')
const UNIT_SSH = [
  '[Unit]',
  'Description=OpenBSD Secure Shell server',
  'After=network.target',
  '',
  '[Service]',
  'ExecStart=/usr/sbin/sshd -D',
  'ExecReload=/bin/kill -HUP $MAINPID',
  '',
  '[Install]',
  'WantedBy=multi-user.target',
  '',
].join('\n')
const UNIT_CRON = [
  '[Unit]',
  'Description=Regular background program processing daemon',
  '',
  '[Service]',
  'ExecStart=/usr/sbin/cron -f -P',
  'Restart=on-failure',
  '',
  '[Install]',
  'WantedBy=multi-user.target',
  '',
].join('\n')
const UNIT_WEBAPP = [
  '[Unit]',
  'Description=Shellstep demo web app',
  'After=network.target',
  '',
  '[Service]',
  'User=dev',
  'WorkingDirectory=/home/dev/projects/webapp',
  'ExecStart=/usr/bin/node /home/dev/projects/webapp/src/app.js',
  '',
  '[Install]',
  'WantedBy=multi-user.target',
  '',
].join('\n')
const UNIT_REPORT = [
  '[Unit]',
  'Description=Nightly report generator',
  '',
  '[Service]',
  'Type=oneshot',
  'User=dev',
  'ExecStart=/home/dev/projects/scripts/report.sh',
  '',
  '[Install]',
  'WantedBy=multi-user.target',
  '',
].join('\n')

export function createFs() {
  // nodes added by the processes and services lessons get fixed inode numbers, so adding
  // them does not renumber anything that already existed
  let fixedIno = 131500
  const fx = (node) => ({ ...node, ino: fixedIno++ })
  let monIno = 131600
  const fm = (node) => ({ ...node, ino: monIno++ })
  let setupIno = 131700
  const fp = (node) => ({ ...node, ino: setupIno++ })
  let netIno = 131800
  const fn = (node) => ({ ...node, ino: netIno++ })
  const unit = (text) => fx(f(text, { ...R, mtime: '2026-12-02 09:00' }))
  const wants = (name) => fx(lnk('/usr/lib/systemd/system/' + name + '.service'))

  const root = d(
    {
      bin: d({ bash: bin(1446024), cat: bin(35000), ls: bin(138208), pwd: bin(35000), sh: fp(bin(125688)) }, R),
      boot: d({ vmlinuz: f('', { ...R, size: 14500000, binary: true }) }, R),
      dev: d({ null: f('', { ...R, mode: 'rw-rw-rw-' }), tty: f('', { ...R, mode: 'rw-rw-rw-' }) }, R),
      etc: d(
        {
          fstab: fp(f(FSTAB, { ...R, mtime: '2026-12-02 09:00' })),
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
          systemd: fx(
            d(
              {
                system: fx(
                  d(
                    {
                      'multi-user.target.wants': fx(
                        d({ 'cron.service': wants('cron'), 'nginx.service': wants('nginx'), 'ssh.service': wants('ssh') }, { ...R, mtime: '2026-12-02 09:00' })
                      ),
                      'report.service': unit(UNIT_REPORT),
                      'webapp.service': unit(UNIT_WEBAPP),
                    },
                    { ...R, mtime: '2026-12-09 17:00' }
                  )
                ),
              },
              { ...R, mtime: '2026-12-02 09:00' }
            )
          ),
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
                'setup.tar.gz': f('', {
                  size: 5242880,
                  binary: true,
                  mtime: '2026-12-09 17:45',
                  archive: { kind: 'tar', gz: true, items: SETUP_ITEMS() },
                }),
              },
              { mtime: '2026-12-09 17:45' }
            ),
            'notes.txt': f('Linux notes\n- pwd shows where you are\n- cd changes directory\n- ls lists files\n', {
              mtime: '2026-12-12 21:10',
              ino: 131075,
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
                site: d(
                  {
                    'README.md': f('# site\n\nA tiny demo project used for practicing search commands.\nTODO: write real instructions here.\n', {
                      mtime: '2026-12-10 09:00',
                    }),
                    'index.html': f(
                      '<!doctype html>\n<html>\n  <head><title>Demo site</title></head>\n  <body>\n    <!-- TODO: replace placeholder content -->\n    <h1>Hello</h1>\n  </body>\n</html>\n',
                      { mtime: '2026-12-10 09:05' }
                    ),
                    'style.css': f('body {\n  font-family: sans-serif;\n  margin: 0;\n}\n/* FIXME: no dark mode yet */\n', {
                      mtime: '2026-12-10 09:10',
                    }),
                    'config.yml': f('port: 3000\nenv: development\n# TODO: set env to production before shipping\n', {
                      mtime: '2026-12-10 09:15',
                    }),
                    'app.js': f('console.log("site running")\n// TODO: add error handling\n// FIXME: this leaks a listener on reload\n', {
                      mtime: '2026-12-10 09:20',
                    }),
                    'notes.txt': f('Launch checklist\n- todo: write the privacy page\n- TODO: tell marketing the date\n- done: buy the domain\n', {
                      mtime: '2026-12-10 09:25',
                    }),
                    scripts: d(
                      {
                        'deploy.sh': f('#!/bin/bash\necho "deploying site"\n# TODO: add a rollback step\n', {
                          mode: 'rwxr-xr-x',
                          mtime: '2026-12-10 09:30',
                        }),
                        'setup.sh': f('#!/bin/bash\necho "installing dependencies"\n', {
                          mode: 'rwxr-xr-x',
                          mtime: '2026-12-10 09:35',
                        }),
                      },
                      { mtime: '2026-12-10 09:35' }
                    ),
                    data: d(
                      {
                        'users.csv': f('id,name,plan\n1,Ada,pro\n2,Grace,free\n3,Linus,pro\n', { mtime: '2026-12-10 09:40' }),
                      },
                      { mtime: '2026-12-10 09:40' }
                    ),
                  },
                  { mtime: '2026-12-10 09:40' }
                ),
              },
              { mtime: '2026-12-10 09:40' }
            ),
            'todo.md': f('# Todo\n- [ ] finish the Linux course\n', { mtime: '2026-12-11 09:00' }),
          }),
        },
        R
      ),
      lib: d({ 'libc.so.6': f('', { ...R, mode: 'rwxr-xr-x', size: 2125328, binary: true }) }, R),
      mnt: fp(d({}, R)),
      proc: d({ cpuinfo: f('', { ...R, size: 0 }), meminfo: f('', { ...R, size: 0 }) }, R),
      root: d({}, { ...R, mode: 'rwx------' }),
      tmp: d({}, { ...R, mode: 'rwxrwxrwt' }),
      usr: d(
        {
          bin: d({ ...Object.fromEntries(USR_BIN_NAMES.map((name) => [name, bin(40000)])), ...Object.fromEntries(SVC_BIN_NAMES.map((name) => [name, fx(bin(40000))])), ...Object.fromEntries(MON_BIN_NAMES.map((name) => [name, fm(bin(40000))])), ...Object.fromEntries(SETUP_BIN_NAMES.map((name) => [name, fp(bin(40000))])), ...Object.fromEntries(NET_BIN_NAMES.map((name) => [name, fn(bin(40000))])) }, R),
          lib: d(
            {
              systemd: fx(
                d(
                  {
                    system: fx(
                      d({ 'cron.service': unit(UNIT_CRON), 'nginx.service': unit(UNIT_NGINX), 'ssh.service': unit(UNIT_SSH) }, { ...R, mtime: '2026-12-02 09:00' })
                    ),
                  },
                  { ...R, mtime: '2026-12-02 09:00' }
                )
              ),
            },
            R
          ),
          share: d(
            {
              man: d(
                { man1: d({ ...Object.fromEntries(MAN_PAGE_NAMES.map((name) => [name + '.1.gz', man()])), ...Object.fromEntries(SVC_BIN_NAMES.map((name) => [name + '.1.gz', fx(man())])), ...Object.fromEntries(MON_BIN_NAMES.map((name) => [name + '.1.gz', fm(man())])), ...Object.fromEntries(SETUP_BIN_NAMES.map((name) => [name + '.1.gz', fp(man())])), ...Object.fromEntries(NET_BIN_NAMES.map((name) => [name + '.1.gz', fn(man())])) }, R) },
                R
              ),
            },
            R
          ),
        },
        R
      ),
      var: d(
        {
          log: d(
            {
              'app.log': f(APP_LOG, { ...R, mtime: '2026-12-14 09:10' }),
              'auth.log': f('Dec 12 09:01:11 linux sshd[812]: Accepted publickey for dev\n', R),
              nginx: d(
                {
                  'access.log': f(ACCESS_SAMPLE, {
                    ...R,
                    size: 3774873,
                    lines: 48210,
                    words: 722400,
                    sample: true,
                    mtime: '2026-12-14 09:12',
                  }),
                  'error.log': f(
                    [
                      '2026/12/14 08:05:50 [error] 412#412: *1 connect() failed (111: Connection refused) while connecting to upstream, client: 10.0.0.9, server: _, request: "GET /api/orders HTTP/1.1"',
                      '2026/12/14 08:12:10 [warn] 412#412: *2 upstream server temporarily disabled while reading response header from upstream',
                      '2026/12/14 08:31:58 [error] 412#412: *3 upstream timed out (110: Connection timed out) while reading response header from upstream',
                      '2026/12/14 09:02:41 [warn] 412#412: *4 conflicting server name "_" on 0.0.0.0:80, ignored',
                    ].join('\n') + '\n',
                    { ...R, mtime: '2026-12-14 09:05' }
                  ),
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
  assignInos(root)
  return root
}

/* ---------- node factories (used by commands that change the filesystem) ---------- */

// new nodes belong to whoever is running the command, with a mode from the umask
const base = (root, o) => {
  const me = getIdentity()
  return { mode: defaultMode(false), owner: me.name, group: me.group, mtime: '', ino: root.nextIno++, born: true, ...o }
}
export const newFile = (root, content = '', o = {}) => ({ type: 'file', content, size: content.length, ...base(root, o) })
export const newDir = (root, o = {}) => ({ type: 'dir', children: {}, size: 4096, ...base(root, { mode: defaultMode(true), ...o }) })
export const newLink = (root, target, o = {}) => ({
  type: 'link',
  target,
  size: target.length,
  ...base(root, { mode: 'rwxrwxrwx', ...o }),
})

// deep copy with fresh inode numbers; `when` (optional) replaces every mtime
export function cloneNode(root, node, when) {
  const me = getIdentity()
  const c = { ...node, ino: root.nextIno++, born: true, owner: me.name, group: me.group }
  delete c.nlink
  if (when) c.mtime = when
  if (node.type === 'dir') {
    c.children = {}
    for (const [k, v] of Object.entries(node.children)) c.children[k] = cloneNode(root, v, when)
  }
  return c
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

export function splitPath(abs) {
  const i = abs.lastIndexOf('/')
  return { dir: abs.slice(0, i) || '/', name: abs.slice(i + 1) }
}

const linkTargetAbs = (cur, target) =>
  target.startsWith('/') ? normalize(target) : normalize(cur.slice(0, cur.lastIndexOf('/')) + '/' + target)

// follow = false returns the symlink itself when the last part is one
export function getNode(root, abs, follow = true, depth = 0) {
  if (depth > 8) return null
  let node = root
  let cur = ''
  const parts = abs.split('/').filter(Boolean)
  for (let i = 0; i < parts.length; i++) {
    if (node.type !== 'dir') return null
    const child = node.children[parts[i]]
    if (!child) return null
    cur += '/' + parts[i]
    node = child
    if (node.type === 'link' && (i < parts.length - 1 || follow)) {
      node = getNode(root, linkTargetAbs(cur, node.target), true, depth + 1)
      if (!node) return null
    }
  }
  return node
}

// absolute path of the thing a link points to (it may not exist)
export const linkAbs = (dirAbs, link) => linkTargetAbs(dirAbs + '/' + 'x', link.target)

// the path with every symlink resolved (null when something is missing)
export function realPath(root, abs, depth = 0) {
  if (depth > 8) return null
  let node = root
  let cur = ''
  for (const part of abs.split('/').filter(Boolean)) {
    if (node.type !== 'dir') return null
    const child = node.children[part]
    if (!child) return null
    cur += '/' + part
    node = child
    if (node.type === 'link') {
      const r = realPath(root, linkTargetAbs(cur, node.target), depth + 1)
      if (r === null) return null
      cur = r
      node = getNode(root, r)
    }
  }
  return cur || '/'
}

// the prompt form of a path: the user's own home shows as ~
export const toDisplay = (abs, home = HOME) =>
  abs === home ? '~' : abs.startsWith(home + '/') ? '~' + abs.slice(home.length) : abs
