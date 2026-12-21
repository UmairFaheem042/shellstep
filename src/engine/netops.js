// Module 7, Network essentials: ip, ping, ss, curl, ssh, dig.
// There is no network here. Every answer comes from small fixed tables in this file: the machine's own
// interfaces, a few made-up servers on the documentation address range 203.0.113.0/24 (that range is
// reserved for examples and never routes anywhere), and a tiny DNS zone. The same tables feed every
// command, so they always agree with each other: dig finds the address that ping then reaches, and curl
// connects to it.
// Two things are NOT made up: the listening sockets that ss shows are read from the process table
// (sh.procs), so `systemctl stop nginx` really makes port 80 vanish from ss and makes curl refuse;
// and names are looked up in /etc/hosts of the virtual filesystem before the DNS zone is asked.
// Nothing uses the real clock: the Date lines come from the fake clock in procops.js.

import { getNode, newFile, resolve, splitPath } from './fs'
import { getIdentity, isRoot } from './identity'
import { canWrite, stamp } from './util'
import { clockHMS, dateNum, wallSec, weekday } from './procops'

const err = (...lines) => ({ out: lines, fail: true })
const hash = (s) => {
  let h = 2166136261
  for (const ch of s) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/
const isIp = (s) => {
  const m = IPV4.exec(s)
  return !!m && m.slice(1).every((n) => Number(n) <= 255)
}

/* ---------- the made-up network ---------- */

export const MY_IP = '192.168.1.42'
const GATEWAY = '192.168.1.1'
const MY_MAC = '52:54:00:3a:7c:19'
const isMine = (ip) => ip.startsWith('127.') || ip === MY_IP

// who answers, how fast (ms), the TTL their replies start with, and which TCP ports are open
const PEERS = {
  '192.168.1.1': { rtt: 1.2, ttl: 64, ports: [53] },
  '192.168.1.10': { rtt: 2.6, ttl: 64, ports: [] },
  '203.0.113.10': { rtt: 14.2, ttl: 57, ports: [80, 443] },
  '203.0.113.20': { rtt: 21.4, ttl: 56, ports: [443] },
  '203.0.113.25': { rtt: 17.8, ttl: 55, ports: [25] },
  '203.0.113.50': { rtt: 38.5, ttl: 52, ports: [22] },
  '203.0.113.53': { rtt: 16.1, ttl: 55, ports: [53] },
  '203.0.113.54': { rtt: 16.4, ttl: 55, ports: [53] },
  '8.8.8.8': { rtt: 9.3, ttl: 118, ports: [53, 443] },
  '1.1.1.1': { rtt: 7.8, ttl: 58, ports: [53, 443] },
  // 203.0.113.99 (down.example.com) is not here: nothing answers at all
}
const JITTER = [0, 0.6, -0.4, 1.1, -0.2, 0.5, -0.6, 0.9]

// reverse lookups (PTR records)
const PTR = {
  '127.0.0.1': 'localhost',
  '203.0.113.10': 'example.com',
  '203.0.113.20': 'api.example.com',
  '203.0.113.50': 'web01.example.com',
  '8.8.8.8': 'dns.google',
  '1.1.1.1': 'one.one.one.one',
}

const SOA_EXAMPLE = 'ns1.example.com. admin.example.com. 2026121401 7200 3600 1209600 3600'
const SOA_ROOT = 'a.root-servers.net. nstld.verisign-grs.com. 2026121400 1800 900 604800 86400'
const ZONE = {
  'example.com': {
    A: ['203.0.113.10'],
    AAAA: ['2001:db8:10::10'],
    MX: ['10 mail.example.com.'],
    NS: ['ns1.example.com.', 'ns2.example.com.'],
    TXT: ['"v=spf1 -all"'],
    SOA: [SOA_EXAMPLE],
  },
  'www.example.com': { CNAME: 'example.com' },
  'mail.example.com': { A: ['203.0.113.25'] },
  'api.example.com': { A: ['203.0.113.20'] },
  'web01.example.com': { A: ['203.0.113.50'] },
  'down.example.com': { A: ['203.0.113.99'] },
  'ns1.example.com': { A: ['203.0.113.53'] },
  'ns2.example.com': { A: ['203.0.113.54'] },
}
const TTL = { A: 300, AAAA: 300, MX: 300, CNAME: 300, PTR: 300, TXT: 300, NS: 86400, SOA: 3600 }
const DNS_TYPES = ['A', 'AAAA', 'MX', 'NS', 'TXT', 'CNAME', 'SOA', 'PTR']
// servers that answer a dig @server: the router (your default), two public ones, and the zone's own server
const DNS_SERVERS = { '192.168.1.1': 'recursive', '8.8.8.8': 'recursive', '1.1.1.1': 'recursive', '203.0.113.53': 'authoritative' }

const rr = (name, type, data) => ({ name: name + '.', ttl: TTL[type], type, data })

// the answer a DNS server gives: { status, answers, authority }
function dnsQuery(name, type) {
  if (type === 'PTR' && name.endsWith('.in-addr.arpa')) {
    const ip = name.replace(/\.in-addr\.arpa$/, '').split('.').reverse().join('.')
    if (PTR[ip]) return { status: 'NOERROR', answers: [rr(name, 'PTR', PTR[ip] + '.')], authority: [] }
    return { status: 'NXDOMAIN', answers: [], authority: [{ name: '.', ttl: 86393, type: 'SOA', data: SOA_ROOT }] }
  }
  const answers = []
  let cur = name
  for (;;) {
    const z = ZONE[cur]
    if (!z) {
      if (answers.length) return { status: 'NOERROR', answers, authority: [] }
      const inZone = cur.endsWith('.example.com')
      return {
        status: 'NXDOMAIN',
        answers: [],
        authority: [inZone ? rr('example.com', 'SOA', SOA_EXAMPLE) : { name: '.', ttl: 86393, type: 'SOA', data: SOA_ROOT }],
      }
    }
    if (type !== 'CNAME' && z.CNAME) {
      answers.push(rr(cur, 'CNAME', z.CNAME + '.'))
      cur = z.CNAME
      continue
    }
    for (const d of z[type] ?? []) answers.push(rr(cur, type, d))
    const authority = answers.length ? [] : [rr('example.com', 'SOA', SOA_EXAMPLE)]
    return { status: 'NOERROR', answers, authority }
  }
}

/* ---------- names: /etc/hosts first, then DNS ---------- */

function hostsEntries(sh) {
  const node = getNode(sh.fs, '/etc/hosts')
  if (!node || node.type !== 'file') return []
  return node.content
    .split('\n')
    .map((l) => l.replace(/#.*/, '').trim().split(/\s+/))
    .filter((w) => w.length > 1 && w[0])
    .map((w) => ({ ip: w[0], names: w.slice(1).map((n) => n.toLowerCase()) }))
}

// { ip, via } or null. An IPv4 address is its own answer.
function lookup(sh, raw) {
  const name = raw.toLowerCase().replace(/\.$/, '')
  if (isIp(name)) return { ip: name, via: 'literal' }
  const h = hostsEntries(sh).find((e) => e.names.includes(name) && isIp(e.ip))
  if (h) return { ip: h.ip, via: 'hosts' }
  const a = dnsQuery(name, 'A').answers.filter((r) => r.type === 'A')
  return a.length ? { ip: a[a.length - 1].data, via: 'dns' } : null
}

// the name ping prints next to an address: /etc/hosts first, then the PTR table
function reverseName(sh, ip) {
  const h = hostsEntries(sh).find((e) => e.ip === ip)
  return h ? h.names[0] : PTR[ip] ?? null
}

/* ---------- what is listening here: read from the process table ---------- */

// one entry per listening socket. Which programs listen is decided by sh.procs, so stopping a service
// really removes its port. `procs` are the processes that hold the socket.
function listeners(sh) {
  const by = (unit) => sh.procs.filter((p) => p.unit === unit).sort((a, b) => b.pid - a.pid)
  const out = []
  const nginx = by('nginx')
  if (nginx.length) {
    out.push({ port: 80, addr: '0.0.0.0', backlog: 511, comm: 'nginx', fd: 6, procs: nginx })
    out.push({ port: 80, addr: '[::]', backlog: 511, comm: 'nginx', fd: 7, procs: nginx })
  }
  const sshd = by('ssh')
  if (sshd.length) {
    out.push({ port: 22, addr: '0.0.0.0', backlog: 128, comm: 'sshd', fd: 3, procs: sshd })
    out.push({ port: 22, addr: '[::]', backlog: 128, comm: 'sshd', fd: 4, procs: sshd })
  }
  const web = by('webapp')
  if (web.length) out.push({ port: 8080, addr: '*', backlog: 511, comm: 'node', fd: 19, procs: web })
  return out.sort((a, b) => (a.addr === '0.0.0.0' ? 0 : a.addr === '[::]' ? 1 : 2) - (b.addr === '0.0.0.0' ? 0 : b.addr === '[::]' ? 1 : 2) || a.port - b.port)
}

// your two logins: a root-owned sshd [priv] and a dev-owned child, both holding the connected socket
const SESSIONS = [
  { priv: 1470, child: 1481, peerPort: 51822 },
  { priv: 2033, child: 2044, peerPort: 51910 },
]
const LAPTOP = '192.168.1.10'

function established(sh) {
  return SESSIONS.filter((s) => sh.procs.some((p) => p.pid === s.child) && sh.procs.some((p) => p.pid === s.priv)).map((s) => ({
    port: 22,
    addr: MY_IP,
    peer: `${LAPTOP}:${s.peerPort}`,
    comm: 'sshd',
    fd: 4,
    procs: sh.procs.filter((p) => p.pid === s.child || p.pid === s.priv).sort((a, b) => a.pid - b.pid),
  }))
}

// what a connection to this address and port does: 'open', 'closed' (refused) or 'down' (no answer at all)
function probe(sh, ip, port) {
  if (isMine(ip)) return listeners(sh).some((l) => l.port === port) ? 'open' : 'closed'
  const peer = PEERS[ip]
  if (!peer) return 'down'
  return peer.ports.includes(port) ? 'open' : 'closed'
}

/* ---------- the clock, in the formats these tools use ---------- */

const httpDate = (sh) => {
  const s = wallSec(sh)
  return `${weekday(s)}, ${String(dateNum(s)).padStart(2, '0')} Dec 2026 ${clockHMS(s)} GMT`
}
const digDate = (sh) => {
  const s = wallSec(sh)
  return `${weekday(s)} Dec ${String(dateNum(s)).padStart(2, ' ')} ${clockHMS(s)} UTC 2026`
}

/* ---------- parsing options ---------- */

// short flags can be bundled (-sIL). `values` lists the ones that take the next word; `long` maps --name to a letter
function parseOpts(args, { flags, values = '', long = {} }) {
  const on = new Set()
  const val = {}
  const rest = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--') {
      rest.push(...args.slice(i + 1))
      break
    }
    if (a.startsWith('--')) {
      const letter = long[a]
      if (!letter) return { error: a }
      if (values.includes(letter)) val[letter] = args[++i]
      else on.add(letter)
      continue
    }
    if (a.startsWith('-') && a.length > 1) {
      for (let k = 1; k < a.length; k++) {
        const ch = a[k]
        if (values.includes(ch)) {
          val[ch] = a.length > k + 1 ? a.slice(k + 1) : args[++i]
          break
        }
        if (!flags.includes(ch)) return { error: '-' + ch, short: true }
        on.add(ch)
      }
      continue
    }
    rest.push(a)
  }
  return { on, val, rest }
}

/* ====================================================================== */
/* ip                                                                     */
/* ====================================================================== */

const IFACES = [
  {
    n: 1, name: 'lo', flags: 'LOOPBACK,UP,LOWER_UP', mtu: 65536, qdisc: 'noqueue', state: 'UNKNOWN', link: 'loopback',
    mac: '00:00:00:00:00:00', brd: '00:00:00:00:00:00',
    v4: [{ cidr: '127.0.0.1/8', text: 'scope host lo', life: 'forever' }],
    v6: [{ cidr: '::1/128', text: 'scope host noprefixroute', life: 'forever' }],
  },
  {
    n: 2, name: 'eth0', flags: 'BROADCAST,MULTICAST,UP,LOWER_UP', mtu: 1500, qdisc: 'fq_codel', state: 'UP', link: 'ether',
    mac: MY_MAC, brd: 'ff:ff:ff:ff:ff:ff',
    v4: [{ cidr: `${MY_IP}/24`, text: 'metric 100 brd 192.168.1.255 scope global dynamic eth0', life: '86217sec' }],
    v6: [{ cidr: 'fe80::5054:ff:fe3a:7c19/64', text: 'scope link', life: 'forever' }],
  },
]

const ROUTES = [
  `default via ${GATEWAY} dev eth0 proto dhcp src ${MY_IP} metric 100`,
  `192.168.1.0/24 dev eth0 proto kernel scope link src ${MY_IP} metric 100`,
  `${GATEWAY} dev eth0 proto dhcp scope link src ${MY_IP} metric 100`,
]

const NEIGH = [
  `${GATEWAY} dev eth0 lladdr 52:54:00:12:35:02 REACHABLE`,
  `${LAPTOP} dev eth0 lladdr 3c:22:fb:7a:19:d0 STALE`,
]

function ipAddr(args, brief, fam) {
  let want = null
  const a = args.filter((x) => x !== 'show' && x !== 'list' && x !== 'dev')
  if (a.length) want = a[0]
  if (want && !IFACES.some((i) => i.name === want)) return err(`Device "${want}" does not exist.`)
  const list = IFACES.filter((i) => !want || i.name === want)
  const out = []
  for (const i of list) {
    const v4 = fam === 6 ? [] : i.v4
    const v6 = fam === 4 ? [] : i.v6
    if (brief) {
      out.push(`${i.name.padEnd(16)} ${i.state.padEnd(14)} ${[...v4, ...v6].map((x) => x.cidr).join(' ')}`.trimEnd())
      continue
    }
    out.push(`${i.n}: ${i.name}: <${i.flags}> mtu ${i.mtu} qdisc ${i.qdisc} state ${i.state} group default qlen 1000`)
    out.push(`    link/${i.link} ${i.mac} brd ${i.brd}`)
    for (const x of v4) out.push(`    inet ${x.cidr} ${x.text}`, `       valid_lft ${x.life} preferred_lft ${x.life}`)
    for (const x of v6) out.push(`    inet6 ${x.cidr} ${x.text}`, `       valid_lft ${x.life} preferred_lft ${x.life}`)
  }
  return { out }
}

function ipLink(args, brief) {
  const a = args.filter((x) => x !== 'show' && x !== 'list' && x !== 'dev')
  const want = a[0] ?? null
  if (want && !IFACES.some((i) => i.name === want)) return err(`Device "${want}" does not exist.`)
  const out = []
  for (const i of IFACES.filter((x) => !want || x.name === want)) {
    if (brief) {
      out.push(`${i.name.padEnd(16)} ${i.state.padEnd(14)} ${i.mac} <${i.flags}>`)
      continue
    }
    out.push(`${i.n}: ${i.name}: <${i.flags}> mtu ${i.mtu} qdisc ${i.qdisc} state ${i.state} mode DEFAULT group default qlen 1000`)
    out.push(`    link/${i.link} ${i.mac} brd ${i.brd}`)
  }
  return { out }
}

function ipRoute(args) {
  const a = args.filter((x) => x !== 'show' && x !== 'list')
  if (a[0] === 'get') {
    const dest = a[1]
    if (!dest) return err('Command "get" is unknown, try "ip route help".')
    if (!isIp(dest)) return err(`Error: inet address is expected rather than "${dest}".`)
    const uid = getIdentity().name === 'root' ? 0 : 1000
    if (dest.startsWith('127.')) return { out: [`local ${dest} dev lo src 127.0.0.1 uid ${uid}`, '    cache <local>'] }
    if (dest === MY_IP) return { out: [`local ${dest} dev lo src ${dest} uid ${uid}`, '    cache <local>'] }
    if (dest.startsWith('192.168.1.')) return { out: [`${dest} dev eth0 src ${MY_IP} uid ${uid}`, '    cache'] }
    return { out: [`${dest} via ${GATEWAY} dev eth0 src ${MY_IP} uid ${uid}`, '    cache'] }
  }
  if (a.length) return err(`Command "${a[0]}" is unknown, try "ip route help".`)
  return { out: ROUTES.slice() }
}

const IP_USAGE = [
  'Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }',
  '       ip [ -force ] -batch filename',
  'where  OBJECT := { address | link | neighbour | route | rule | ... }',
  '       OPTIONS := { -V[ersion] | -s[tatistics] | -4 | -6 | -br[ief] | ... }',
]

function ipCommand(sh, args) {
  let brief = false
  let fam = 0
  let i = 0
  for (; i < args.length && args[i].startsWith('-'); i++) {
    const o = args[i]
    if (o === '-br' || o === '-brief' || o === '--brief') brief = true
    else if (o === '-4' || o === '-family=inet') fam = 4
    else if (o === '-6') fam = 6
    else if (o === '-c' || o === '-color' || o === '-o') continue
    else if (o === '-V' || o === '-Version' || o === '--version') return { out: ['ip utility, iproute2-6.1.0, libbpf 1.3.0'] }
    else return err(`Option "${o}" is unknown, try "ip -help".`)
  }
  const [obj, ...rest] = args.slice(i)
  if (!obj) return { out: IP_USAGE, fail: true }
  const is = (...names) => names.includes(obj)
  const verb = rest[0]
  const changes = ['add', 'del', 'delete', 'change', 'replace', 'set', 'flush']
  if (is('addr', 'address', 'a', 'ad', 'addre', 'addres', 'link', 'l', 'li', 'route', 'r', 'ro', 'rou', 'neigh', 'neighbor', 'neighbour', 'n', 'ne') && changes.includes(verb)) {
    if (!isRoot()) return err('RTNETLINK answers: Operation not permitted')
    return { out: ['(practice shell: changing the network setup is not simulated, so nothing was changed)'] }
  }
  if (is('addr', 'address', 'a', 'ad', 'addre', 'addres')) return ipAddr(rest, brief, fam)
  if (is('link', 'l', 'li')) return ipLink(rest, brief)
  if (is('route', 'r', 'ro', 'rou')) return ipRoute(rest)
  if (is('neigh', 'neighbor', 'neighbour', 'n', 'ne')) return { out: NEIGH.slice() }
  if (is('help')) return { out: IP_USAGE }
  return err(`Object "${obj}" is unknown, try "ip help".`)
}

/* ====================================================================== */
/* ping                                                                   */
/* ====================================================================== */

const PING_USAGE = 'Usage: ping [-aAbBdDfhLnOqrRUvV46] [-c count] [-i interval] [-I interface] [-W timeout] destination'

function pingCommand(sh, args) {
  const p = parseOpts(args, { flags: 'qn46vAD', values: 'ciWwsIt', long: { '--help': 'h' } })
  if (p.error) {
    if (p.error === '--help') return { out: [PING_USAGE] }
    return err(p.short ? `ping: invalid option -- '${p.error.slice(1)}'` : `ping: unrecognized option '${p.error}'`, PING_USAGE)
  }
  if (!p.rest.length) return err('ping: usage error: Destination address required')
  const dest = p.rest[0]
  let count = 4
  const stopsByItself = p.val.c !== undefined
  if (stopsByItself) {
    if (!/^\d+$/.test(p.val.c) || Number(p.val.c) < 1) return err(`ping: invalid argument: '${p.val.c}'`)
    count = Number(p.val.c)
  }
  const hit = lookup(sh, dest)
  if (!hit) return err(`ping: ${dest}: Name or service not known`)
  const { ip } = hit
  const peerName = reverseName(sh, ip)
  const out = [`PING ${dest} (${ip}) 56(84) bytes of data.`]
  const local = isMine(ip)
  const peer = PEERS[ip]
  const onLan = ip.startsWith('192.168.1.') && !peer && !local
  const quiet = p.on.has('q')
  const times = []
  if (local || peer) {
    const ttl = local ? 64 : peer.ttl
    const from = peerName ? `${peerName} (${ip})` : ip
    for (let n = 0; n < count; n++) {
      const t = local ? 0.026 + [0, 0.008, 0.002, 0.015, 0.005, 0.011, 0.001, 0.009][n % 8] : Math.round((peer.rtt + JITTER[n % 8]) * 10) / 10
      times.push(t)
      if (!quiet) out.push(`64 bytes from ${from}: icmp_seq=${n + 1} ttl=${ttl} time=${local ? t.toFixed(3) : t.toFixed(1)} ms`)
    }
  } else if (onLan) {
    // a neighbour that does not answer ARP: the kernel itself reports it, once per packet
    for (let n = 0; n < count; n++) out.push(`From ${MY_IP} icmp_seq=${n + 1} Destination Host Unreachable`)
  }
  if (!stopsByItself) out.push('^C')
  const got = times.length
  out.push('', `--- ${dest} ping statistics ---`)
  const loss = Math.round(((count - got) / count) * 100)
  const errors = onLan ? `, +${count} errors` : ''
  out.push(`${count} packets transmitted, ${got} received${errors}, ${loss}% packet loss, time ${count === 1 ? 0 : (count - 1) * 1000 + 3 + count}ms`)
  if (got) {
    const min = Math.min(...times)
    const max = Math.max(...times)
    const avg = times.reduce((a, b) => a + b, 0) / got
    const mdev = Math.sqrt(times.reduce((a, b) => a + (b - avg) ** 2, 0) / got)
    out.push(`rtt min/avg/max/mdev = ${[min, avg, max, mdev].map((x) => x.toFixed(3)).join('/')} ms`)
  } else if (onLan) out.push(`pipe ${count}`)
  return { out, fail: got === 0 }
}

/* ====================================================================== */
/* ss                                                                     */
/* ====================================================================== */

const SERVICE_NAMES = { 22: 'ssh', 25: 'smtp', 53: 'domain', 80: 'http', 443: 'https', 8080: 'http-alt' }

function ssCommand(sh, args) {
  const p = parseOpts(args, {
    flags: 'tulnpa46',
    long: { '--tcp': 't', '--udp': 'u', '--listening': 'l', '--numeric': 'n', '--processes': 'p', '--all': 'a' },
  })
  if (p.error) return err(p.short ? `ss: invalid option -- '${p.error.slice(1)}'` : `ss: unrecognized option '${p.error}'`, 'Usage: ss [ OPTIONS ]', '       ss [ OPTIONS ] [ FILTER ]')
  if (p.rest.length) return err('ss: filter expressions are not simulated in this practice shell: pipe the output into grep instead, for example ss -tln | grep :80')
  const { on } = p
  const wantTcp = on.has('t') || !on.has('u')
  const wantUdp = on.has('u') || !on.has('t')
  const showNetid = wantTcp && wantUdp
  const listen = on.has('l') || on.has('a')
  const conn = !on.has('l') || on.has('a')
  const numeric = on.has('n')
  const me = getIdentity().name
  const portText = (n) => (numeric ? String(n) : SERVICE_NAMES[n] ?? String(n))

  const rows = []
  if (wantTcp && listen) {
    for (const l of listeners(sh)) {
      if (on.has('4') && l.addr === '[::]') continue
      if (on.has('6') && l.addr !== '[::]' && l.addr !== '*') continue
      rows.push({ state: 'LISTEN', q: l.backlog, local: `${l.addr}:${portText(l.port)}`, peer: l.addr === '[::]' ? '[::]:*' : l.addr === '*' ? '*:*' : '0.0.0.0:*', l })
    }
  }
  if (wantTcp && conn && !on.has('6')) {
    for (const e of established(sh)) {
      const [pa, pp] = e.peer.split(':')
      rows.push({ state: 'ESTAB', q: 0, local: `${e.addr}:${portText(e.port)}`, peer: `${pa}:${pp}`, l: e })
    }
  }
  // (no UDP sockets listen on this machine, so -u only adds the Netid column)

  const withProc = on.has('p')
  const procText = (l) => {
    const vis = l.procs.filter((x) => me === 'root' || x.user === me)
    return vis.length ? `users:(${vis.map((x) => `("${l.comm}",pid=${x.pid},fd=${l.fd})`).join(',')})` : ''
  }
  const head = { netid: 'Netid', state: 'State', rq: 'Recv-Q', sq: 'Send-Q', local: 'Local Address:Port', peer: 'Peer Address:Port', proc: 'Process' }
  const table = rows.map((r) => ({ netid: 'tcp', state: r.state, rq: '0', sq: String(r.q), local: r.local, peer: r.peer, proc: withProc ? procText(r.l) : '' }))
  const w = (k) => Math.max(head[k].length, ...table.map((r) => r[k].length))
  const wNet = showNetid ? w('netid') : 0
  const [wState, wRq, wSq, wLocal, wPeer] = ['state', 'rq', 'sq', 'local', 'peer'].map(w)
  const line = (r) =>
    [
      showNetid ? r.netid.padEnd(wNet) : null,
      r.state.padEnd(wState),
      r.rq.padEnd(wRq),
      r.sq.padEnd(wSq),
      r.local.padStart(wLocal),
      r.peer.padEnd(wPeer),
      withProc ? r.proc : null,
    ]
      .filter((x) => x !== null)
      .join(' ')
      .trimEnd()
  return { out: [line(head), ...table.map(line)] }
}

/* ====================================================================== */
/* curl                                                                   */
/* ====================================================================== */

const NGINX_WELCOME = [
  '<!DOCTYPE html>', '<html>', '<head>', '<title>Welcome to nginx!</title>', '</head>', '<body>',
  '<h1>Welcome to nginx!</h1>',
  '<p>If you see this page, the nginx web server is successfully installed and working.</p>',
  '</body>', '</html>', '',
].join('\n')
const nginxError = (code, text, who) => `<html>\n<head><title>${code} ${text}</title></head>\n<body>\n<center><h1>${code} ${text}</h1></center>\n<hr><center>${who}</center>\n</body>\n</html>\n`
const EXAMPLE_PAGE = [
  '<!doctype html>', '<html>', '<head>', '    <title>Example Domain</title>', '</head>', '<body>', '<div>',
  '    <h1>Example Domain</h1>',
  '    <p>This domain is for use in illustrative examples in documents.</p>',
  '</div>', '</body>', '</html>', '',
].join('\n')
const USERS_JSON = '[{"id":1,"name":"Ada"},{"id":2,"name":"Grace"},{"id":3,"name":"Linus"}]'

const REASONS = { 200: 'OK', 301: 'Moved Permanently', 400: 'Bad Request', 404: 'Not Found' }

// the web server behind (address, port), or null when that socket is not a web server.
// returns { status, type, body, location?, server, h2, extra: [[header, value]] }
function web(sh, ip, port, tls, path) {
  const bare = path.split('?')[0]
  if (isMine(ip)) {
    if (port === 80 && !tls && listeners(sh).some((l) => l.comm === 'nginx')) {
      if (bare === '/' || bare === '/index.html') return { status: 200, type: 'text/html', body: NGINX_WELCOME, server: 'nginx/1.24.0 (Ubuntu)' }
      return { status: 404, type: 'text/html', body: nginxError(404, 'Not Found', 'nginx/1.24.0 (Ubuntu)'), server: 'nginx/1.24.0 (Ubuntu)' }
    }
    if (port === 8080 && !tls && listeners(sh).some((l) => l.comm === 'node')) {
      const base = { type: 'application/json; charset=utf-8', server: null, extra: [['X-Powered-By', 'Express']] }
      if (bare === '/') return { ...base, status: 200, body: '{"app":"webapp","status":"ok"}' }
      if (bare === '/api/users') return { ...base, status: 200, body: USERS_JSON }
      return { ...base, status: 404, body: '{"error":"Not Found"}' }
    }
    return null
  }
  if (ip === '203.0.113.10') {
    if (port === 80 && !tls) return { status: 301, type: 'text/html', body: nginxError(301, 'Moved Permanently', 'nginx'), server: 'nginx', location: `https://example.com${path}` }
    if (port === 443 && tls) {
      if (bare === '/') return { status: 200, type: 'text/html', body: EXAMPLE_PAGE, server: 'nginx', h2: true }
      if (bare === '/robots.txt') return { status: 200, type: 'text/plain', body: 'User-agent: *\nDisallow:\n', server: 'nginx', h2: true }
      return { status: 404, type: 'text/html', body: nginxError(404, 'Not Found', 'nginx'), server: 'nginx', h2: true }
    }
    if (port === 443) return { status: 400, type: 'text/html', body: nginxError(400, 'Bad Request', 'nginx') .replace('</center>\n<hr>', '</center>\n<center>The plain HTTP request was sent to HTTPS port</center>\n<hr>'), server: 'nginx' }
  }
  if (ip === '203.0.113.20' && port === 443) {
    if (!tls) return { status: 400, type: 'text/html', body: nginxError(400, 'Bad Request', 'nginx'), server: 'nginx' }
    const base = { type: 'application/json', server: null, h2: true }
    if (bare === '/') return { ...base, status: 200, body: '{"name":"example api","version":"1.0"}' }
    if (bare === '/health') return { ...base, status: 200, body: '{"status":"ok"}' }
    if (bare === '/users') return { ...base, status: 200, body: USERS_JSON }
    return { ...base, status: 404, body: '{"error":"not found"}' }
  }
  return null
}

function headerLines(sh, r) {
  const h2 = !!r.h2
  const name = (n) => (h2 ? n.toLowerCase() : n)
  const out = [h2 ? `HTTP/2 ${r.status}` : `HTTP/1.1 ${r.status} ${REASONS[r.status]}`]
  if (r.server) out.push(`${name('Server')}: ${r.server}`)
  out.push(`${name('Date')}: ${httpDate(sh)}`, `${name('Content-Type')}: ${r.type}`, `${name('Content-Length')}: ${r.body.length}`)
  for (const [k, v] of r.extra ?? []) out.push(`${name(k)}: ${v}`)
  if (r.location) out.push(`${name('Location')}: ${r.location}`)
  if (!h2) out.push('Connection: keep-alive')
  return out
}

const bodyLines = (b) => b.replace(/\n$/, '').split('\n')

function parseUrl(raw) {
  const m = /^(?:([a-zA-Z][a-zA-Z0-9+.-]*):\/\/)?([^/:?#]*)(?::(\d+))?([/?#].*)?$/.exec(raw)
  if (!m) return null
  const scheme = (m[1] ?? 'http').toLowerCase()
  let path = m[4] ?? '/'
  if (path[0] === '?') path = '/' + path
  return { scheme, host: m[2], port: m[3] ? Number(m[3]) : scheme === 'https' ? 443 : 80, path: path.split('#')[0] }
}

const METER_HEAD = [
  '  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current',
  '                                 Dload  Upload   Total   Spent    Left  Speed',
]
const meterLine = (n) => {
  const speed = String(Math.max(1, Math.round(n * 9.3))).padStart(5)
  return `100 ${String(n).padStart(5)}  100 ${String(n).padStart(5)}    0     0  ${speed}      0 --:--:-- --:--:-- --:--:-- ${speed}`
}

// writes a downloaded body into the virtual filesystem; returns an error line or null
function saveBody(sh, path, body) {
  if (path === '/dev/null') return null
  const abs = resolve(sh.cwd, path)
  const { dir, name } = splitPath(abs)
  const parent = getNode(sh.fs, dir)
  if (!parent || parent.type !== 'dir' || !name) return `Warning: Failed to create the file ${path}: No such file or directory`
  const node = getNode(sh.fs, abs)
  if (node && node.type === 'dir') return `Warning: Failed to open the file ${path}: Is a directory`
  if (node ? !canWrite(node) : !canWrite(parent)) return `Warning: Failed to open the file ${path}: Permission denied`
  const t = stamp(sh)
  if (node) {
    node.content = body
    node.size = body.length
    node.mtime = t
  } else {
    parent.children[name] = newFile(sh.fs, body, { mtime: t })
    parent.mtime = t
  }
  return null
}

const CURL_LONG = {
  '--silent': 's', '--show-error': 'S', '--head': 'I', '--include': 'i', '--location': 'L', '--verbose': 'v',
  '--fail': 'f', '--remote-name': 'O', '--output': 'o', '--write-out': 'w', '--insecure': 'k',
}

function curlCommand(sh, args) {
  const p = parseOpts(args, { flags: 'sSIiLvfOk46', values: 'owXdHuAFTm', long: { ...CURL_LONG, '--request': 'X', '--data': 'd', '--header': 'H', '--user': 'u', '--user-agent': 'A', '--max-time': 'm' } })
  const more = ["curl: try 'curl --help' or 'curl --manual' for more information"]
  if (p.error) return err(`curl: option ${p.error}: is unknown`, ...more)
  for (const k of 'XdHuAFTm') {
    if (p.val[k] !== undefined) return err(`curl: option -${k}: is not simulated in this practice shell (supported: -s -S -I -i -L -v -f -o -O -w)`, ...more)
  }
  if (!p.rest.length) return err(...more)
  const out = []
  let failed = false
  let outFile = p.val.o
  for (const raw of p.rest) {
    const r = fetchOne(sh, p, raw, outFile)
    outFile = undefined
    out.push(...r.out)
    if (r.fail) failed = true
  }
  return { out, fail: failed }
}

function fetchOne(sh, p, raw, outFile) {
  const { on, val } = p
  const silent = on.has('s')
  const out = []
  const fail = (code, text) => ({ out: silent && !on.has('S') ? [] : [...out, `curl: (${code}) ${text}`], fail: true })
  let url = parseUrl(raw)
  if (!url || !url.host) return fail(3, 'URL rejected: No host part in the URL')
  if (!['http', 'https'].includes(url.scheme)) return fail(1, `Protocol "${url.scheme}" not supported`)

  let status
  let finalBody
  const head = on.has('I')
  const showHeaders = on.has('i') || head
  const verbose = on.has('v')
  let seen = 0
  for (;;) {
    const tls = url.scheme === 'https'
    const hit = lookup(sh, url.host)
    if (!hit) return fail(6, `Could not resolve host: ${url.host}`)
    const state = probe(sh, hit.ip, url.port)
    if (verbose) out.push(`*   Trying ${hit.ip}:${url.port}...`)
    if (state === 'closed') return fail(7, `Failed to connect to ${url.host} port ${url.port} after ${isMine(hit.ip) ? 0 : Math.round(PEERS[hit.ip]?.rtt ?? 20)} ms: Couldn't connect to server`)
    if (state === 'down') return fail(28, `Failed to connect to ${url.host} port ${url.port} after ${130000 + (hash(url.host) % 9000)} ms: Connection timed out`)
    const r = web(sh, hit.ip, url.port, tls, url.path)
    if (!r) return tls ? fail(35, 'OpenSSL/3.0.13: error:0A00010B:SSL routines::wrong version number') : fail(1, 'Received HTTP/0.9 when not allowed')
    const hdrs = headerLines(sh, r)
    if (verbose) {
      out.push(`* Connected to ${url.host} (${hit.ip}) port ${url.port}`)
      if (tls) out.push('* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384', '* Server certificate:', `*  subject: CN=${url.host}`, '*  SSL certificate verify ok.', '* using HTTP/2')
      out.push(`> ${head ? 'HEAD' : 'GET'} ${url.path} ${r.h2 ? 'HTTP/2' : 'HTTP/1.1'}`, `> Host: ${url.host}${url.port === (tls ? 443 : 80) ? '' : ':' + url.port}`, '> User-Agent: curl/8.5.0', '> Accept: */*', '>')
      out.push(...hdrs.map((l) => `< ${l}`), '<')
    } else if (showHeaders) {
      out.push(...hdrs, '')
    }
    status = r.status
    finalBody = r.body
    if (on.has('L') && r.location && seen < 10) {
      seen++
      const next = parseUrl(r.location)
      if (next) {
        if (verbose) out.push(`* Issue another request to this URL: '${r.location}'`)
        url = next
        continue
      }
    }
    break
  }

  if (on.has('f') && status >= 400) return fail(22, `The requested URL returned error: ${status}`)

  const toFile = outFile !== undefined || on.has('O')
  if (toFile) {
    let name = outFile
    if (name === undefined) {
      name = url.path.split('?')[0].split('/').pop()
      if (!name) return { out: [...out, 'curl: Remote file name has no length!', 'curl: (23) Failure writing output to destination'], fail: true }
    }
    if (!silent) out.push(...METER_HEAD, meterLine(finalBody.length))
    const bad = saveBody(sh, name, finalBody)
    if (bad) return { out: [...out, bad, 'curl: (23) Failure writing output to destination'], fail: true }
  } else if (!head) {
    out.push(...bodyLines(finalBody))
  }
  if (verbose) out.push(`* Connection #0 to host ${url.host} left intact`)
  if (val.w !== undefined) out.push(...val.w.replace(/%\{http_code\}/g, String(status)).replace(/\\n/g, '\n').replace(/\n$/, '').split('\n'))
  return { out, fail: false }
}

/* ====================================================================== */
/* ssh                                                                    */
/* ====================================================================== */

// ssh remembers every host it has connected to (~/.ssh/known_hosts on a real machine). It is kept on the
// shell, not in the virtual home folder, so the home folder lists exactly what the earlier lessons show.
export function createNetState() {
  return { knownHosts: [] }
}

function fingerprint(host) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  let s = hash(host) || 1
  let out = ''
  for (let i = 0; i < 43; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    out += A[s >>> 26]
  }
  return 'SHA256:' + out
}

const SSH_USAGE = 'usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-i identity_file] [-l login_name] [-p port] [-o option] destination [command [argument ...]]'

// the commands a remote machine can answer in this practice shell
function remoteRun(sh, machine, user, words) {
  const [cmd, ...rest] = words
  const s = wallSec(sh)
  if (cmd === 'hostname') return [machine.short]
  if (cmd === 'whoami') return [user]
  if (cmd === 'pwd') return [`/home/${user}`]
  if (cmd === 'uname') return [rest.includes('-r') ? machine.kernel : rest.includes('-a') ? `Linux ${machine.short} ${machine.kernel} #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux` : 'Linux']
  if (cmd === 'echo') return [rest.join(' ')]
  if (cmd === 'ls' && !rest.length) return ['app  backups  notes.txt']
  if (cmd === 'uptime') return [` ${clockHMS(s)} up ${machine.up},  ${machine.users} user${machine.users === 1 ? '' : 's'},  load average: 0.08, 0.03, 0.01`]
  return `bash: line 1: ${cmd}: command not found`
}

function sshCommand(sh, args) {
  const p = parseOpts(args, { flags: '46AaCfGgKkMNnqsTtVvXxY', values: 'pilo', long: {} })
  if (p.on?.has('V')) return { out: ['OpenSSH_9.6p1 Ubuntu-3ubuntu13.5, OpenSSL 3.0.13 30 Jan 2024'] }
  if (p.error) return err(p.short ? `ssh: unknown option -- ${p.error.slice(1)}` : `ssh: unknown option ${p.error}`, SSH_USAGE)
  if (!p.rest.length) return { out: [SSH_USAGE], fail: true }
  const [target, ...cmdWords] = p.rest
  let user = p.val.l ?? getIdentity().name
  let host = target
  const at = target.lastIndexOf('@')
  if (at >= 0) {
    user = target.slice(0, at)
    host = target.slice(at + 1)
  }
  const port = p.val.p === undefined ? 22 : Number(p.val.p)
  if (!Number.isInteger(port) || port < 1 || port > 65535) return err(`Bad port '${p.val.p}'`)
  const hit = lookup(sh, host)
  if (!hit) return err(`ssh: Could not resolve hostname ${host}: Name or service not known`)
  const state = probe(sh, hit.ip, port)
  if (state === 'closed') return err(`ssh: connect to host ${host} port ${port}: Connection refused`)
  if (state === 'down') return err(`ssh: connect to host ${host} port ${port}: Connection timed out`)
  // an open port that is not an ssh server (a web server, say) answers with something ssh cannot read
  if (port !== 22) return err('kex_exchange_identification: Connection closed by remote host', `Connection closed by ${hit.ip} port ${port}`)
  const machine = isMine(hit.ip) ? { short: 'linux', kernel: '6.8.0-generic', up: '5 days,  2:12', users: 2 } : { short: 'web01', kernel: '6.8.0-48-generic', up: '41 days,  3:12', users: 1 }

  const out = []
  const known = host.toLowerCase()
  if (!sh.knownHosts.includes(known)) {
    out.push(
      `The authenticity of host '${host} (${hit.ip})' can't be established.`,
      `ED25519 key fingerprint is ${fingerprint(known)}.`,
      'This key is not known by any other names.',
      'Are you sure you want to continue connecting (yes/no/[fingerprint])? yes',
      `Warning: Permanently added '${host}' (ED25519) to the list of known hosts.`
    )
    sh.knownHosts.push(known)
  }
  const prompt = `${user}@${host}'s password: `
  if (user !== 'dev') {
    out.push(prompt, 'Permission denied, please try again.', prompt, 'Permission denied, please try again.', prompt, `${user}@${host}: Permission denied (publickey,password).`)
    return { out, fail: true }
  }
  out.push(prompt)
  if (cmdWords.length) {
    const r = remoteRun(sh, machine, user, cmdWords)
    if (typeof r === 'string') return { out: [...out, r], fail: true }
    return { out: [...out, ...r] }
  }
  out.push(
    `Welcome to Ubuntu 24.04 LTS (GNU/Linux ${machine.kernel} x86_64)`,
    '',
    `Last login: Sat Dec 12 18:20:11 2026 from ${LAPTOP}`,
    `(practice shell: a live remote session is not simulated, so you stay on this machine. To run one command over there, add it: ssh ${user}@${host} hostname)`,
    `Connection to ${host} closed.`
  )
  return { out }
}

/* ====================================================================== */
/* dig                                                                    */
/* ====================================================================== */

const DIG_VERSION = 'DiG 9.18.28-0ubuntu0.24.04.1-Ubuntu'
const DIG_USAGE = ['Usage:  dig [@global-server] [q-opt] {global-d-opt} host [@local-server] {local-d-opt}', '            [ host [@local-server] {local-d-opt} [...]]', 'Use "dig -h" (or "dig -h | more") for complete list of options']

const pad = (text, col) => text + '\t'.repeat(Math.max(1, Math.ceil((col - text.length) / 8)))
const rrLine = (r) => `${pad(r.name, 24)}${r.ttl}\tIN\t${r.type}\t${r.data}`

// the size of the answer packet on the wire, in bytes (names are counted uncompressed)
const wireName = (n) => (n === '.' ? 1 : n.replace(/\.$/, '').length + 2)
function msgSize(name, answers, authority) {
  const rdata = (r) => (r.type === 'A' ? 4 : r.type === 'AAAA' ? 16 : r.type === 'MX' ? 2 + wireName(r.data.split(' ')[1]) : r.type === 'TXT' ? r.data.length - 1 : r.type === 'SOA' ? r.data.split(' ').slice(0, 2).reduce((a, x) => a + wireName(x), 20) : wireName(r.data))
  return 12 + wireName(name) + 4 + [...answers, ...authority].reduce((a, r) => a + 12 + rdata(r), 0) + 11
}

function digCommand(sh, args) {
  let server = null
  let name
  let type = 'A'
  let short = false
  let sections = true
  let showAnswer = true
  let reverse = null
  const words = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a.startsWith('@')) server = a.slice(1)
    else if (a === '+short') short = true
    else if (a === '+noall') {
      sections = false
      showAnswer = false
    } else if (a === '+answer') showAnswer = true
    else if (a === '+nocmd' || a === '+noquestion') continue
    else if (a === '-x') reverse = args[++i]
    else if (a === '-t') type = (args[++i] ?? 'A').toUpperCase()
    else if (a.startsWith('+') || a.startsWith('-')) return err(`dig: Invalid option: ${a}`, DIG_USAGE[0])
    else words.push(a)
  }
  // a record type may come before or after the name (dig example.com MX, or dig MX example.com)
  name = words.find((w) => !DNS_TYPES.includes(w.toUpperCase())) ?? null
  const typeWord = words.find((w) => DNS_TYPES.includes(w.toUpperCase()))
  if (typeWord) type = typeWord.toUpperCase()
  if (reverse !== null) {
    if (!isIp(reverse)) return err(`;; Invalid IP address: ${reverse}`)
    name = reverse.split('.').reverse().join('.') + '.in-addr.arpa'
    type = 'PTR'
  }
  if (name === null) return { out: DIG_USAGE, fail: true }
  if (!DNS_TYPES.includes(type)) return err(`;; Warning, ignoring invalid type ${type}`)
  name = name.toLowerCase().replace(/\.$/, '')

  // which server answers
  let serverAddr = GATEWAY
  if (server !== null) {
    const hit = lookup(sh, server)
    if (!hit) return err(`;; couldn't get address for '${server}': not found`)
    serverAddr = hit.ip
  }
  const kind = DNS_SERVERS[serverAddr]
  const header = ['', `; <<>> ${DIG_VERSION} <<>> ${[server !== null ? '@' + server : null, reverse !== null ? '-x' : null, reverse ?? name, reverse !== null ? null : type === 'A' ? null : type].filter(Boolean).join(' ')}`]
  if (!kind) {
    const lost = `;; communications error to ${serverAddr}#53: timed out`
    if (short) return { out: [lost, lost, lost, ';; no servers could be reached'], fail: true }
    return { out: [lost, lost, lost, ...header, '; (1 server found)', ';; global options: +cmd', ';; no servers could be reached'], fail: true }
  }

  const q = dnsQuery(name, type)
  if (short) return { out: q.answers.map((r) => r.data) }
  const flags = kind === 'authoritative' ? 'qr aa rd' : 'qr rd ra'
  const id = (hash(name + type) % 60000) + 1000
  const msec = 6 + (hash(name + serverAddr) % 26)
  const qname = name + '.'
  const out = []
  if (sections) {
    out.push(...header)
    if (server !== null) out.push('; (1 server found)')
    out.push(';; global options: +cmd', ';; Got answer:', `;; ->>HEADER<<- opcode: QUERY, status: ${q.status}, id: ${id}`)
    out.push(`;; flags: ${flags}; QUERY: 1, ANSWER: ${q.answers.length}, AUTHORITY: ${q.authority.length}, ADDITIONAL: 1`, '')
    out.push(';; OPT PSEUDOSECTION:', '; EDNS: version: 0, flags:; udp: 1232', ';; QUESTION SECTION:', `${pad(';' + qname, 32)}IN\t${type}`, '')
  }
  if (q.answers.length && showAnswer) {
    if (sections) out.push(';; ANSWER SECTION:')
    out.push(...q.answers.map(rrLine))
    if (sections) out.push('')
  }
  if (sections) {
    if (q.authority.length) out.push(';; AUTHORITY SECTION:', ...q.authority.map(rrLine), '')
    out.push(`;; Query time: ${msec} msec`, `;; SERVER: ${serverAddr}#53(${server !== null ? server : serverAddr}) (UDP)`, `;; WHEN: ${digDate(sh)}`, `;; MSG SIZE  rcvd: ${msgSize(qname, q.answers, q.authority)}`, '')
  }
  return { out }
}

/* ---------- registration, docs ---------- */

export const netCommands = {
  ip: ipCommand,
  ping: pingCommand,
  ss: ssCommand,
  curl: curlCommand,
  ssh: sshCommand,
  dig: digCommand,
}

export const netDocs = {
  ip: {
    short: 'show and manage network interfaces, addresses and routes',
    synopsis: 'ip [-br] [-4|-6] OBJECT [COMMAND]',
    desc: 'ip shows how this machine is wired to the network. ip addr lists the addresses of each interface, ip link lists the interfaces themselves (state and MAC address), ip route shows where traffic goes and ip neigh shows the machines seen on the local network. OBJECT may be shortened: ip a, ip r. Changing anything needs root, and this practice shell only reads.',
    options: [
      ['addr', 'the IP addresses of every interface (or of one: ip addr show eth0)'],
      ['link', 'the interfaces: up or down, MAC address'],
      ['route', 'the routing table (ip route get ADDR: which way one address goes)'],
      ['neigh', 'neighbours on the local network (the ARP table)'],
      ['-br', 'brief: one line per interface'],
      ['-4 / -6', 'only IPv4 or only IPv6 addresses'],
    ],
  },
  ping: {
    short: 'send ICMP echo requests to a host and wait for the replies',
    synopsis: 'ping [-c COUNT] [-q] DESTINATION',
    desc: 'Send a small packet to DESTINATION (a name or an address) and print how long the reply took. A real ping runs until you press Ctrl+C. Here, without -c it sends 4 packets and prints ^C itself. A reply proves the machine is up and the route works. No reply does not always mean it is down: some hosts drop ping on purpose.',
    options: [
      ['-c N', 'stop after N packets'],
      ['-q', 'quiet: print only the summary'],
      ['-W N', 'seconds to wait for each reply'],
    ],
  },
  ss: {
    short: 'show sockets: what is listening, and who is connected',
    synopsis: 'ss [-tulnpa]',
    desc: 'ss lists network sockets. Without options it shows the connections that are open now. -l shows the sockets that are waiting for connections (listening) instead, and -a shows both. -t and -u pick TCP or UDP. -n keeps numbers (22) instead of service names (ssh). -p adds the program that owns each socket, but you only see programs you own unless you use sudo. This practice shell lists TCP and UDP only, and filter expressions are not simulated: pipe into grep instead.',
    options: [
      ['-t', 'TCP sockets'],
      ['-u', 'UDP sockets'],
      ['-l', 'listening sockets only'],
      ['-a', 'listening and connected sockets'],
      ['-n', 'numbers, not service names'],
      ['-p', 'the program that owns each socket'],
      ['-4 / -6', 'only IPv4 or only IPv6'],
    ],
  },
  curl: {
    short: 'transfer data from or to a server using URLs',
    synopsis: 'curl [OPTIONS] URL',
    desc: 'Fetch a URL and print the answer. The URL may leave out http://, which curl assumes. By default only the body is printed. Use -I to see just the headers, -i to see the headers and the body, and -L to follow redirects. This practice shell supports the options below; -X, -d and -H are not simulated.',
    options: [
      ['-s', 'silent: no progress meter and no error text'],
      ['-S', 'with -s, still show errors'],
      ['-I', 'headers only (a HEAD request)'],
      ['-i', 'include the response headers'],
      ['-L', 'follow redirects'],
      ['-v', 'verbose: show the request and the response'],
      ['-f', 'fail on HTTP errors such as 404'],
      ['-o FILE', 'save the body to FILE'],
      ['-O', 'save it under the name in the URL'],
      ['-w TEXT', 'print TEXT after, e.g. %{http_code}'],
    ],
  },
  ssh: {
    short: 'log in to another machine over an encrypted connection',
    synopsis: 'ssh [-p PORT] [USER@]HOST [COMMAND]',
    desc: 'Connect to the ssh server on HOST. The first time, ssh shows the host key fingerprint and asks you to trust it, then remembers it. Then it asks for a password (or uses your key). Without a COMMAND you get a shell on the other machine; with one, ssh runs it there, prints the output and comes back. This practice shell answers the prompts for you and cannot hold a live session open: a remote login only prints the welcome text and disconnects, and a few remote commands work (hostname, whoami, pwd, uname, uptime).',
    options: [
      ['-p N', 'connect to port N instead of 22'],
      ['-l USER', 'log in as USER (same as USER@HOST)'],
      ['-V', 'print the ssh version'],
    ],
  },
  dig: {
    short: 'ask a DNS server about a name',
    synopsis: 'dig [@SERVER] NAME [TYPE] [+short]',
    desc: 'Look up NAME in DNS and print the full conversation: the question, the answer section, which server answered and how long it took. TYPE is a record type: A (IPv4 address, the default), AAAA (IPv6), MX (mail), NS (name servers), TXT, CNAME (an alias), SOA. @SERVER asks that server instead of your default one. -x ADDR does a reverse lookup, from an address to a name. dig asks DNS only, it never reads /etc/hosts.',
    options: [
      ['@SERVER', 'ask this DNS server'],
      ['+short', 'print only the answers'],
      ['+noall', 'with +answer: just the answer lines'],
      ['-x ADDR', 'reverse lookup: address to name'],
    ],
  },
}
