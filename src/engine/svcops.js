// systemd services and the journal: systemctl, journalctl.
// Five units exist (nginx, ssh, cron, webapp, report). Whether a unit is enabled is read from
// the virtual filesystem (a symlink in multi-user.target.wants), exactly as on a real system.
// Starting a unit really adds processes to sh.procs, so ps and top see them.

import { APP_LOG, getNode, newLink } from './fs'
import { isRoot } from './identity'
import { BOOT, agoText, clockHMS, dateNum, signalNumber, spawnProc, wallSec, weekday } from './procops'
import { seg, stamp } from './util'

const err = (...lines) => ({ out: lines, fail: true })
const p2 = (n) => String(n).padStart(2, '0')

const WANTS = '/etc/systemd/system/multi-user.target.wants'

/* ---------- the units ---------- */

const SPECS = {
  nginx: {
    desc: 'A high performance web server and a reverse proxy server',
    path: '/usr/lib/systemd/system/nginx.service',
    docs: 'man:nginx(8)',
    type: 'forking',
    startExec: '/usr/sbin/nginx -g daemon on; master_process on;',
    reload: true,
    quote: true,
    procs: [
      { user: 'root', comm: 'nginx', cmd: 'nginx: master process /usr/sbin/nginx -g daemon on; master_process on;', vsz: 55152, rss: 5384, shr: 4300, reloads: true },
      { child: true, user: 'www-data', comm: 'nginx', cmd: 'nginx: worker process', stat: 'S', vsz: 55840, rss: 4056, shr: 2900, respawn: true },
    ],
  },
  ssh: {
    desc: 'OpenBSD Secure Shell server',
    path: '/usr/lib/systemd/system/ssh.service',
    type: 'simple',
    reload: true,
    quote: true,
    procs: [{ user: 'root', comm: 'sshd', cmd: 'sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups', vsz: 15432, rss: 6824, shr: 5600 }],
  },
  cron: {
    desc: 'Regular background program processing daemon',
    path: '/usr/lib/systemd/system/cron.service',
    type: 'simple',
    restart: true, // the unit file says Restart=on-failure
    procs: [{ user: 'root', comm: 'cron', cmd: '/usr/sbin/cron -f -P', vsz: 8596, rss: 3456, shr: 3200 }],
  },
  webapp: {
    desc: 'Shellstep demo web app',
    path: '/etc/systemd/system/webapp.service',
    type: 'simple',
    procs: [{ user: 'dev', comm: 'node', cmd: '/usr/bin/node /home/dev/projects/webapp/src/app.js', stat: 'Ssl', vsz: 1148284, rss: 52844, shr: 38720, cpu: 1.2 }],
  },
  report: {
    desc: 'Nightly report generator',
    path: '/etc/systemd/system/report.service',
    type: 'oneshot',
    execPath: '/home/dev/projects/scripts/report.sh',
    procs: [],
  },
}

const ALIAS = { sshd: 'ssh' }

function resolveUnit(raw) {
  const n = raw.replace(/\.service$/, '')
  const name = ALIAS[n] ?? n
  return SPECS[name] ? name : null
}
const full = (raw) => (raw.endsWith('.service') ? raw : raw + '.service')

/* ---------- the journal ---------- */

const entry = (t, ident, pid, unit, prio, msg) => ({ t, ident, pid, unit, prio, msg })
const at = (day, h, m, s) => day * 86400 + h * 3600 + m * 60 + s
const PRIO_OF = { INFO: 6, WARN: 4, ERROR: 3 }

function seedJournal() {
  const E = []
  const sd = (t, unit, msg, prio = 6) => E.push(entry(t, 'systemd', 1, unit, prio, msg))
  sd(BOOT + 4, 'systemd-journald.service', 'Started systemd-journald.service - Journal Service.')
  sd(BOOT + 9, 'cron.service', 'Started cron.service - Regular background program processing daemon.')
  E.push(entry(BOOT + 9, 'cron', 640, 'cron.service', 6, '(CRON) INFO (pidfile fd = 3)'))
  E.push(entry(BOOT + 9, 'cron', 640, 'cron.service', 6, '(CRON) INFO (Skipping @reboot jobs -- not system startup)'))
  sd(BOOT + 22, 'nginx.service', 'Starting nginx.service - A high performance web server and a reverse proxy server...')
  sd(BOOT + 22, 'nginx.service', 'Started nginx.service - A high performance web server and a reverse proxy server.')
  E.push(entry(BOOT + 25, 'sshd', 812, 'ssh.service', 6, 'Server listening on 0.0.0.0 port 22.'))
  E.push(entry(BOOT + 25, 'sshd', 812, 'ssh.service', 6, 'Server listening on :: port 22.'))
  sd(BOOT + 25, 'ssh.service', 'Started ssh.service - OpenBSD Secure Shell server.')
  // cron's own hourly job, from the system crontab (/etc/crontab: 17 * * * * root cd / && run-parts --report /etc/cron.hourly)
  E.push(entry(at(0, 8, 17, 1), 'CRON', 1850, 'cron.service', 6, '(root) CMD (cd / && run-parts --report /etc/cron.hourly)'))
  E.push(entry(at(0, 9, 17, 1), 'CRON', 2010, 'cron.service', 6, '(root) CMD (cd / && run-parts --report /etc/cron.hourly)'))
  sd(at(-2, 9, 0, 1), 'apt-daily.service', 'Started apt-daily.service - Daily apt download activities.')
  const key = 'ED25519 SHA256:q8w2Zk1vJ3mXn0aPYb7LrHcDt5Uv9EoFg4sK6iT2yMA'
  E.push(entry(at(-2, 9, 1, 11), 'sshd', 812, 'ssh.service', 6, `Accepted publickey for dev from 10.0.0.2 port 51322 ssh2: ${key}`))

  // report.service failed this morning because its script does not exist
  const script = '/home/dev/projects/scripts/report.sh'
  sd(at(0, 7, 0, 1), 'report.service', 'Starting report.service - Nightly report generator...')
  E.push(entry(at(0, 7, 0, 1), '(report)', 1102, 'report.service', 3, `report.service: Unable to locate executable '${script}': No such file or directory`))
  E.push(entry(at(0, 7, 0, 1), '(report)', 1102, 'report.service', 3, `report.service: Failed at step EXEC spawning ${script}: No such file or directory`))
  sd(at(0, 7, 0, 1), 'report.service', 'report.service: Main process exited, code=exited, status=203/EXEC', 4)
  sd(at(0, 7, 0, 1), 'report.service', "report.service: Failed with result 'exit-code'.", 4)
  sd(at(0, 7, 0, 1), 'report.service', 'Failed to start report.service - Nightly report generator.', 3)

  // the web app logs to the journal, using the same lines as /var/log/app.log
  sd(at(0, 8, 0, 1), 'webapp.service', 'Started webapp.service - Shellstep demo web app.')
  for (const line of APP_LOG.trim().split('\n')) {
    const m = /^\d{4}-\d\d-\d\d (\d\d):(\d\d):(\d\d) (INFO|WARN|ERROR)\s+(.*)$/.exec(line)
    if (m) E.push(entry(at(0, +m[1], +m[2], +m[3]), 'webapp', 1204, 'webapp.service', PRIO_OF[m[4]], m[5]))
  }
  E.push(entry(at(0, 8, 55, 3), 'sshd', 1470, 'ssh.service', 6, `Accepted publickey for dev from 10.0.0.2 port 50993 ssh2: ${key}`))
  E.push(entry(at(0, 9, 20, 14), 'sshd', 2033, 'ssh.service', 6, `Accepted publickey for dev from 10.0.0.2 port 52814 ssh2: ${key}`))
  return E.sort((a, b) => a.t - b.t)
}

const entryText = (e) => `Dec ${String(dateNum(e.t)).padStart(2, ' ')} ${clockHMS(e.t)} linux ${e.ident}${e.pid != null ? `[${e.pid}]` : ''}: ${e.msg}`
const entryLine = (e) => (e.prio <= 3 ? [seg(entryText(e), 'broken')] : entryText(e))

function jlog(sh, ident, pid, unit, prio, msg) {
  sh.journal.push({ t: wallSec(sh), ident, pid, unit, prio, msg })
}
const sysd = (sh, name, prio, msg) => jlog(sh, 'systemd', 1, name + '.service', prio, msg)

/* ---------- state ---------- */

export function createServiceState() {
  const done = 'code=exited, status=0/SUCCESS'
  return {
    services: {
      nginx: { active: 'active', since: BOOT + 22, mainPid: 412, cpuSecs: 1.204, exit: done },
      ssh: { active: 'active', since: BOOT + 25, mainPid: 812, cpuSecs: 3.3, exit: done },
      cron: { active: 'active', since: BOOT + 9, mainPid: 640, cpuSecs: 2.2, exit: done },
      webapp: { active: 'active', since: at(0, 8, 0, 1), mainPid: 1204, cpuSecs: 96.5, exit: done },
      report: { active: 'failed', since: at(0, 7, 0, 1), mainPid: 1102, cpuSecs: 0.001, exit: 'code=exited, status=203/EXEC', result: 'exit-code' },
    },
    journal: seedJournal(),
  }
}

const isEnabled = (sh, name) => getNode(sh.fs, `${WANTS}/${name}.service`, false)?.type === 'link'

/* ---------- starting and stopping ---------- */

function spawnOne(sh, name, ps, mainPid) {
  return spawnProc(sh, sh.nextPid++, ps.child ? mainPid : 1, ps.user, ps.comm, ps.cmd, {
    stat: ps.stat ?? 'Ss', vsz: ps.vsz, rss: ps.rss, shr: ps.shr, cpu: ps.cpu ?? 0, cpuSecs: 0.03,
    unit: name, reloads: ps.reloads, respawn: ps.respawn,
  })
}

function spawnService(sh, name) {
  let main = null
  for (const ps of SPECS[name].procs) {
    const p = spawnOne(sh, name, ps, main?.pid)
    if (!main) main = p
  }
  return main
}

// the oneshot unit "report": runs a script once, then is done. returns an error list, or null
function runOneshot(sh, name) {
  const spec = SPECS[name]
  const st = sh.services[name]
  const pid = sh.nextPid++
  const script = spec.execPath
  sysd(sh, name, 6, `Starting ${name}.service - ${spec.desc}...`)
  const node = getNode(sh.fs, script)
  let problem = null
  if (!node || node.type !== 'file') problem = !node ? 'No such file or directory' : 'Permission denied'
  else if (node.mode[2] !== 'x') problem = 'Permission denied'
  if (problem) {
    if (problem.startsWith('No such')) jlog(sh, '(report)', pid, `${name}.service`, 3, `${name}.service: Unable to locate executable '${script}': ${problem}`)
    else jlog(sh, '(report)', pid, `${name}.service`, 3, `${name}.service: Failed to execute ${script}: ${problem}`)
    jlog(sh, '(report)', pid, `${name}.service`, 3, `${name}.service: Failed at step EXEC spawning ${script}: ${problem}`)
    sysd(sh, name, 4, `${name}.service: Main process exited, code=exited, status=203/EXEC`)
    sysd(sh, name, 4, `${name}.service: Failed with result 'exit-code'.`)
    sysd(sh, name, 3, `Failed to start ${name}.service - ${spec.desc}.`)
    Object.assign(st, { active: 'failed', since: wallSec(sh), mainPid: pid, cpuSecs: 0.001, exit: 'code=exited, status=203/EXEC', result: 'exit-code' })
    return [
      `Job for ${name}.service failed because the control process exited with error code.`,
      `See "systemctl status ${name}.service" and "journalctl -xeu ${name}.service" for details.`,
    ]
  }
  sysd(sh, name, 6, `${name}.service: Deactivated successfully.`)
  sysd(sh, name, 6, `Finished ${name}.service - ${spec.desc}.`)
  Object.assign(st, { active: 'inactive', since: wallSec(sh), mainPid: pid, cpuSecs: 0.012, exit: 'code=exited, status=0/SUCCESS', result: 'success' })
  return null
}

function startService(sh, name) {
  const st = sh.services[name]
  if (st.active === 'active') return null
  const spec = SPECS[name]
  if (spec.type === 'oneshot') return runOneshot(sh, name)
  if (spec.type === 'forking') sysd(sh, name, 6, `Starting ${name}.service - ${spec.desc}...`)
  const main = spawnService(sh, name)
  sysd(sh, name, 6, `Started ${name}.service - ${spec.desc}.`)
  Object.assign(st, { active: 'active', since: wallSec(sh), mainPid: main.pid, cpuSecs: 0.031, exit: null, result: undefined })
  return null
}

function stopService(sh, name) {
  const st = sh.services[name]
  if (st.active !== 'active') return
  const spec = SPECS[name]
  sysd(sh, name, 6, `Stopping ${name}.service - ${spec.desc}...`)
  sh.procs = sh.procs.filter((p) => p.unit !== name)
  sysd(sh, name, 6, `${name}.service: Deactivated successfully.`)
  sysd(sh, name, 6, `Stopped ${name}.service - ${spec.desc}.`)
  Object.assign(st, { active: 'inactive', since: wallSec(sh), exit: 'code=exited, status=0/SUCCESS', result: 'success' })
}

// called when kill ends a process that belongs to a service
export function serviceProcessExited(sh, p, sig) {
  if (!p.unit) return
  const name = p.unit
  const spec = SPECS[name]
  const st = sh.services[name]
  if (!st || st.active !== 'active') return
  if (p.pid !== st.mainPid) {
    // nginx's master starts a new worker when one dies
    const ps = spec.procs.find((x) => x.respawn)
    if (p.respawn && ps) spawnOne(sh, name, ps, st.mainPid)
    return
  }
  sh.procs = sh.procs.filter((x) => x.unit !== name) // the helpers go with their master
  if (['TERM', 'HUP', 'INT', 'PIPE'].includes(sig.name)) {
    // systemd counts these as an ordinary way for a process to end
    sysd(sh, name, 6, `${name}.service: Deactivated successfully.`)
    Object.assign(st, { active: 'inactive', since: wallSec(sh), exit: `code=killed, signal=${sig.name}`, result: 'success' })
    return
  }
  sysd(sh, name, 4, `${name}.service: Main process exited, code=killed, status=${signalNumber(sig.name)}/${sig.name}`)
  sysd(sh, name, 4, `${name}.service: Failed with result 'signal'.`)
  if (spec.restart) {
    st.restarts = (st.restarts ?? 0) + 1
    sysd(sh, name, 6, `${name}.service: Scheduled restart job, restart counter is at ${st.restarts}.`)
    sysd(sh, name, 6, `Stopped ${name}.service - ${spec.desc}.`)
    const main = spawnService(sh, name)
    sysd(sh, name, 6, `Started ${name}.service - ${spec.desc}.`)
    Object.assign(st, { active: 'active', since: wallSec(sh), mainPid: main.pid, exit: null })
    return
  }
  Object.assign(st, { active: 'failed', since: wallSec(sh), exit: `code=killed, signal=${sig.name}`, result: 'signal' })
}

/* ---------- status ---------- */

const memText = (kib) => (kib >= 1024 ? `${(kib / 1024).toFixed(1)}M` : `${kib}K`)
function cpuText(s) {
  if (s < 1) return `${Math.round(s * 1000)}ms`
  if (s < 60) return `${s.toFixed(3)}s`
  return `${Math.floor(s / 60)}min ${(s % 60).toFixed(3)}s`
}
const dateText = (sec) => `${weekday(sec)} 2026-12-${p2(dateNum(sec))} ${clockHMS(sec)} UTC`
const label = (name, value) => `${(name + ':').padStart(12)} ${value}`

function statusLines(sh, name, nLines) {
  const spec = SPECS[name]
  const st = sh.services[name]
  const now = wallSec(sh)
  const procs = sh.procs.filter((p) => p.unit === name)
  const out = []

  const dot = st.active === 'active' ? '●' : st.active === 'failed' ? '×' : '○'
  const dotClass = st.active === 'active' ? 'exec' : st.active === 'failed' ? 'broken' : undefined
  out.push([seg(dot + ' ', dotClass), seg(`${name}.service - ${spec.desc}`)])
  out.push(label('Loaded', `loaded (${spec.path}; ${isEnabled(sh, name) ? 'enabled' : 'disabled'}; preset: enabled)`))

  const ago = agoText(now - st.since)
  if (st.active === 'active') {
    out.push([seg(label('Active', '')), seg('active (running)', 'exec'), seg(` since ${dateText(st.since)}; ${ago}`)])
  } else if (st.active === 'failed') {
    out.push([seg(label('Active', '')), seg(`failed (Result: ${st.result})`, 'broken'), seg(` since ${dateText(st.since)}; ${ago}`)])
  } else {
    out.push(label('Active', `inactive (dead) since ${dateText(st.since)}; ${ago}`))
  }
  if (spec.docs) out.push(label('Docs', spec.docs))
  if (spec.type === 'forking' && st.active === 'active') {
    out.push(label('Process', `${st.mainPid - 1} ExecStart=${spec.startExec} (code=exited, status=0/SUCCESS)`))
  }
  if (spec.type === 'oneshot') out.push(label('Process', `${st.mainPid} ExecStart=${spec.execPath} (${st.exit})`))
  out.push(label('Main PID', st.active === 'active' ? `${st.mainPid} (${procs[0]?.comm ?? spec.procs[0].comm})` : `${st.mainPid} (${st.exit})`))
  if (st.active === 'active') {
    out.push(label('Tasks', `${procs.length} (limit: 4547)`))
    out.push(label('Memory', memText(procs.reduce((sum, p) => sum + p.rss, 0))))
  }
  out.push(label('CPU', cpuText(st.cpuSecs)))
  if (st.active === 'active') {
    out.push(label('CGroup', `/system.slice/${name}.service`))
    procs.forEach((p, i) => {
      const last = i === procs.length - 1
      out.push(`${' '.repeat(13)}${last ? '└─' : '├─'}${p.pid} ${spec.quote ? `"${p.cmd}"` : p.cmd}`)
    })
  }
  const log = sh.journal.filter((e) => e.unit === `${name}.service`).slice(-nLines)
  if (log.length) out.push('', ...log.map(entryLine))
  return out
}

/* ---------- systemctl ---------- */

const NEEDS_ROOT = new Set(['start', 'stop', 'restart', 'reload', 'enable', 'disable'])
const VERBS = ['status', 'start', 'stop', 'restart', 'reload', 'enable', 'disable', 'is-active', 'is-enabled', 'daemon-reload']

function enableUnit(sh, name) {
  if (isEnabled(sh, name)) return []
  const dir = getNode(sh.fs, WANTS)
  const t = stamp(sh)
  const link = `${WANTS}/${name}.service`
  dir.children[`${name}.service`] = newLink(sh.fs, SPECS[name].path, { mtime: t })
  dir.mtime = t
  return [`Created symlink ${link} → ${SPECS[name].path}.`]
}

function disableUnit(sh, name) {
  if (!isEnabled(sh, name)) return []
  const dir = getNode(sh.fs, WANTS)
  delete dir.children[`${name}.service`]
  dir.mtime = stamp(sh)
  return [`Removed '${WANTS}/${name}.service'.`]
}

function systemctlCommand(sh, args) {
  let now = false
  let quiet = false
  let nLines = 10
  const pos = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--now') now = true
    else if (a === '-q' || a === '--quiet') quiet = true
    else if (a === '--no-pager' || a === '-l' || a === '--full' || a === '--no-ask-password') continue
    else if (a === '-n' || a === '--lines') nLines = Number(args[++i])
    else if (a.startsWith('--lines=')) nLines = Number(a.slice(8))
    else if (a.startsWith('-') && a.length > 1) return err(`systemctl: unrecognized option '${a}'`)
    else pos.push(a)
  }
  if (!Number.isFinite(nLines) || nLines < 0) nLines = 10
  const [verb, ...raws] = pos
  if (!verb) {
    return err(`systemctl: this practice shell supports ${VERBS.join(', ')}.`, 'Try: systemctl status nginx')
  }
  if (!VERBS.includes(verb)) return err(`Unknown command verb '${verb}'.`)
  if (verb === 'daemon-reload') {
    // systemd re-reads the unit files from disk: nothing visible changes in this practice shell
    return isRoot() ? { out: [] } : err('Failed to reload daemon: Interactive authentication required.')
  }
  if (!raws.length) return err('Too few arguments.')

  const out = []
  let failed = false
  const fail = (...lines) => {
    out.push(...lines)
    failed = true
  }

  if (NEEDS_ROOT.has(verb) && !isRoot()) {
    if (verb === 'enable' || verb === 'disable') return err(`Failed to ${verb} unit: Interactive authentication required.`)
    return err(`Failed to ${verb} ${full(raws[0])}: Interactive authentication required.`, `See system logs and 'systemctl status ${full(raws[0])}' for details.`)
  }

  for (const raw of raws) {
    const name = resolveUnit(raw)
    const unitName = full(raw)
    if (!name) {
      if (verb === 'status') fail(`Unit ${unitName} could not be found.`)
      else if (verb === 'is-active') {
        out.push('inactive')
        failed = true
      }
      else if (verb === 'is-enabled') fail(`Failed to get unit file state for ${unitName}: No such file or directory`)
      else if (verb === 'enable' || verb === 'disable') fail(`Failed to ${verb} unit: Unit file ${unitName} does not exist.`)
      else fail(`Failed to ${verb} ${unitName}: Unit ${unitName} ${verb === 'stop' ? 'not loaded' : 'not found'}.`)
      continue
    }
    const st = sh.services[name]
    if (verb === 'status') {
      out.push(...statusLines(sh, name, nLines))
      if (st.active !== 'active') failed = true
    } else if (verb === 'is-active') {
      if (!quiet) out.push(st.active)
      if (st.active !== 'active') failed = true
    } else if (verb === 'is-enabled') {
      const on = isEnabled(sh, name)
      if (!quiet) out.push(on ? 'enabled' : 'disabled')
      if (!on) failed = true
    } else if (verb === 'start') {
      const problem = startService(sh, name)
      if (problem) fail(...problem)
    } else if (verb === 'stop') {
      stopService(sh, name)
    } else if (verb === 'restart') {
      stopService(sh, name)
      const problem = startService(sh, name)
      if (problem) fail(...problem)
    } else if (verb === 'reload') {
      if (!SPECS[name].reload || st.active !== 'active') {
        fail(`Failed to reload ${name}.service: Job type reload is not applicable for unit ${name}.service.`)
      } else {
        sysd(sh, name, 6, `Reloading ${name}.service - ${SPECS[name].desc}...`)
        sysd(sh, name, 6, `Reloaded ${name}.service - ${SPECS[name].desc}.`)
      }
    } else if (verb === 'enable') {
      out.push(...enableUnit(sh, name))
      if (now) {
        const problem = startService(sh, name)
        if (problem) fail(...problem)
      }
    } else if (verb === 'disable') {
      out.push(...disableUnit(sh, name))
      if (now) stopService(sh, name)
    }
  }
  return { out, fail: failed }
}

/* ---------- journalctl ---------- */

const LEVELS = { emerg: 0, alert: 1, crit: 2, err: 3, warning: 4, notice: 5, info: 6, debug: 7 }

function journalctlCommand(sh, args) {
  const units = []
  let lines = null
  let prio = null
  let reverse = false
  let follow = false
  let sinceBoot = false

  const value = (a, short, long, i) => {
    // -u nginx, -unginx, --unit nginx, --unit=nginx
    if (a === short || a === long) return { v: args[i + 1], skip: 1 }
    if (a.startsWith(long + '=')) return { v: a.slice(long.length + 1), skip: 0 }
    if (a.startsWith(short) && a.length > short.length && !a.startsWith('--')) return { v: a.slice(short.length), skip: 0 }
    return null
  }

  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    let m
    if ((m = value(a, '-u', '--unit', i))) {
      if (m.v === undefined) return err("journalctl: option requires an argument -- 'u'")
      units.push(full(ALIAS[m.v.replace(/\.service$/, '')] ?? m.v))
      i += m.skip
    } else if ((m = value(a, '-n', '--lines', i))) {
      const n = Number(m.v)
      if (m.v === undefined || !Number.isInteger(n) || n < 0) return err(`journalctl: failed to parse lines '${m.v ?? ''}'`)
      lines = n
      i += m.skip
    } else if ((m = value(a, '-p', '--priority', i))) {
      const level = /^[0-7]$/.test(m.v ?? '') ? Number(m.v) : LEVELS[m.v]
      if (level === undefined) return err(`journalctl: unknown log level '${m.v ?? ''}'`)
      prio = level
      i += m.skip
    } else if (a === '-r' || a === '--reverse') reverse = true
    else if (a === '-f' || a === '--follow') follow = true
    else if (a === '-b' || a === '--boot') sinceBoot = true
    else if (['--no-pager', '-e', '-x', '-a', '-l', '--full', '-q', '--quiet'].includes(a)) continue
    else return err(`journalctl: this practice shell does not support the option '${a}' yet.`)
  }

  let list = sh.journal.slice()
  if (units.length) list = list.filter((e) => units.includes(e.unit))
  if (prio !== null) list = list.filter((e) => e.prio <= prio)
  if (sinceBoot) list = list.filter((e) => e.t >= BOOT)
  if (follow && lines === null) lines = 10
  if (lines !== null) list = lines === 0 ? [] : list.slice(-lines)
  if (reverse) list.reverse()
  const out = list.length ? list.map(entryLine) : ['-- No entries --']
  if (follow) out.push('(journalctl -f keeps waiting for new lines. In a real terminal press Ctrl+C to stop it.)')
  return { out }
}

/* ---------- docs ---------- */

export const svcDocs = {
  systemctl: {
    short: 'control the systemd services',
    synopsis: 'systemctl VERB [UNIT]...',
    desc: 'Ask systemd (the first process on the machine, PID 1) about its services, or to change them. status, is-active and is-enabled only look. start, stop, restart, reload, enable and disable change things, and need root: use sudo.',
    options: [
      ['status', 'show whether a service runs, its processes and its last log lines'],
      ['start / stop', 'start or stop it right now'],
      ['restart', 'stop it, then start it again'],
      ['reload', 'ask it to re-read its configuration without stopping'],
      ['enable', 'start it automatically at every boot'],
      ['disable', 'stop starting it at boot'],
      ['is-active', 'print active, inactive or failed'],
      ['is-enabled', 'print enabled or disabled'],
      ['daemon-reload', 'read the unit files again after you edit one'],
      ['--now', 'with enable or disable: also start or stop it right now'],
    ],
  },
  journalctl: {
    short: 'read the system journal (the logs)',
    synopsis: 'journalctl [-u UNIT] [-n LINES] [-p LEVEL] [-r] [-f] [-b]',
    desc: 'Print log messages from the journal that systemd keeps. With no options it prints everything, oldest first.',
    options: [
      ['-u UNIT', 'only the messages of one service'],
      ['-n N', 'only the last N lines'],
      ['-p LEVEL', 'only this level and worse: err, warning, info ...'],
      ['-r', 'newest first'],
      ['-f', 'follow: keep printing new lines as they arrive'],
      ['-b', 'only messages since the last boot'],
    ],
  },
}

export const svcCommands = {
  systemctl: systemctlCommand,
  journalctl: journalctlCommand,
}
