// One animated scene per lesson for the PROBLEM step.
// To add a scene for a new lesson, add its id to SCENES and a caption to CAPTIONS.

const SCENES = {
  'introduction-to-linux': 'system',
  'paths-and-navigation': 'lost',
  'listing-files': 'hidden',
  'reading-files': 'reading',
  'managing-files': 'messy',
  links: 'links',
  'archives-and-compression': 'parcel',
  'searching-text': 'haystack',
  'editing-files': 'editor',
  'text-processing': 'pipeline',
  'users-and-permissions': 'locks',
  processes: 'tasks',
  'systemd-services': 'services',
  'monitoring-and-performance': 'gauges',
  'schedule-jobs': 'clock',
  'package-management': 'packages',
  'disks-and-filesystem': 'drives',
  'shell-configuration': 'dotfile',
  'network-essentials': 'network',
}

const CAPTIONS = {
  system: 'You are at a prompt, but what is actually behind it?',
  lost: 'Every command runs from somewhere. Which directory is this?',
  hidden: 'ls shows some names, but is that everything?',
  reading: 'A log with 48,210 lines. Dumping it all on the screen would be a flood.',
  messy: 'Files pile up. You need to create, copy, move and delete them on purpose.',
  links: 'Two names, one file? Or two copies? And what if one name disappears?',
  parcel: 'Sending hundreds of files one by one is slow. How do you send one smaller thing?',
  haystack: 'Somewhere in these files is the one line you need. Which file is it in?',
  editor: 'You want to change one line inside a file you already have open.',
  pipeline: 'The answer is buried in raw data. Can a chain of small tools dig it out?',
  locks: 'Three people, three files. Who may read, change or run what?',
  tasks: 'The server feels slow. Something is eating the CPU: which program is it?',
  services: 'After a reboot, who starts these programs, and who notices when one dies?',
  gauges: 'Slow could be CPU, memory or disk. Which one is it?',
  clock: 'It is 02:30 and the backup must run. Nobody is awake to press enter.',
  packages: 'You need htop, and it is not installed. Download an installer, or is there a better way?',
  drives: 'A new disk is plugged in, but nothing in the file tree changed. Where is it?',
  dotfile: 'Terminal one knows ll. A new terminal does not. Why?',
  network: 'The page will not load. Is it this machine, the router, DNS or the server?',
  question: 'There is a problem to solve. Step through the lesson to solve it.',
}

const P = {
  '/': [200, 44],
  home: [88, 100],
  etc: [200, 100],
  var: [312, 100],
  dev: [88, 160],
  nginx: [200, 160],
  log: [312, 160],
}
const EDGES = [['/', 'home'], ['/', 'etc'], ['/', 'var'], ['home', 'dev'], ['etc', 'nginx'], ['var', 'log']]

function SystemScene() {
  return (
    <>
      <div className="sys-stack">
        {['Shell', 'Distribution', 'Kernel', 'Hardware'].map((n, i) => (
          <div className="sys-box" key={n} style={{ animationDelay: `${i * 0.4}s` }}>
            <b>{n}</b>
            <span className="q">?</span>
          </div>
        ))}
      </div>
      <div className="sys-term">
        <div>
          dev@???:~$ <span className="cursor" />
        </div>
        <div className="sys-think">Which system is this?</div>
      </div>
    </>
  )
}

function LostScene() {
  return (
    <>
      <svg viewBox="0 0 400 190" className="lost-svg" role="img" aria-label="A file tree with a marker that keeps jumping around">
        <g className="lost-edges">
          {EDGES.map(([a, b], i) => (
            <line key={i} x1={P[a][0]} y1={P[a][1]} x2={P[b][0]} y2={P[b][1]} />
          ))}
        </g>
        {Object.entries(P).map(([name, [x, y]]) => (
          <g key={name}>
            <rect x={x - 34} y={y - 11} width="68" height="22" rx="7" className="lost-node" />
            <text x={x} y={y + 4} textAnchor="middle" className="lost-text">
              {name}
            </text>
          </g>
        ))}
        <g className="lost-marker">
          <rect x="-24" y="-38" width="48" height="19" rx="9.5" />
          <text y="-25" textAnchor="middle">
            you ?
          </text>
        </g>
      </svg>
      <div className="scene-badge">
        <span>CURRENT DIR</span>
        <b className="blink">???</b>
      </div>
    </>
  )
}

function HiddenScene() {
  const seen = ['Documents', 'Downloads', 'notes.txt', 'projects', 'todo.md']
  const unseen = ['.bashrc', '.config', '.profile']
  return (
    <>
      <div className="folder-card">
        <div className="folder-title">a folder you cannot see into yet</div>
        <div className="tiles">
          {seen.map((n, i) => (
            <div className="tile known" key={n} style={{ animationDelay: `${i * 0.25}s` }}>
              {n}
            </div>
          ))}
          {unseen.map((n) => (
            <div className="tile-wrap" key={n}>
              <div className="tile unknown">{n}</div>
              <em>?</em>
            </div>
          ))}
        </div>
      </div>
      <div className="scene-badge">
        <span>VISIBLE</span>
        <b>5</b>
        <span>UNSEEN</span>
        <b className="blink">?</b>
      </div>
    </>
  )
}

function ReadingScene() {
  const widths = [92, 64, 80, 48, 88, 70, 56, 84, 60, 76, 90, 52, 68, 82, 58, 74]
  return (
    <>
      <div className="doc-win">
        <div className="doc-title">access.log</div>
        <div className="doc-view">
          <div className="doc-lines">
            {[...widths, ...widths].map((w, i) => (
              <i key={i} style={{ width: `${w}%` }} />
            ))}
          </div>
        </div>
      </div>
      <div className="scene-badge">
        <span>LINES</span>
        <b>48,210</b>
        <span>SIZE</span>
        <b>3.6 MB</b>
      </div>
    </>
  )
}

function MessyScene() {
  const names = ['draft.txt', 'old copy', 'notes (2)', 'img1.jpg', 'tmp', 'report', 'final?', 'backup']
  return (
    <>
      <div className="messy">
        {names.map((n, i) => (
          <div className="mess-tile" key={n} style={{ animationDelay: `${i * 0.35}s`, '--r': `${(i % 4) * 4 - 6}deg` }}>
            {n}
          </div>
        ))}
      </div>
      <div className="scene-badge">
        <span>ORGANISED</span>
        <b className="blink">NO</b>
      </div>
    </>
  )
}

function LinksScene() {
  return (
    <>
      <div className="names-col">
        <div className="name-tag a">notes.txt</div>
        <div className="name-tag b">backup.txt</div>
      </div>
      <div className="arrows">
        <span />
        <span />
      </div>
      <div className="data-card">
        <div className="data-title">data on disk</div>
        <i /> <i /> <i />
        <b className="blink">?</b>
      </div>
    </>
  )
}

function ParcelScene() {
  const files = ['a.txt', 'b.txt', 'c.jpg', 'd.pdf', 'e.log', 'f.md', 'g.js', 'h.csv', 'i.png']
  return (
    <>
      <div className="pile">
        {files.map((n, i) => (
          <div className="pile-file" key={n} style={{ animationDelay: `${i * 0.2}s` }}>
            {n}
          </div>
        ))}
      </div>
      <div className="big-arrow">→</div>
      <div className="parcel">
        <div className="parcel-box">?</div>
        <span>one smaller file</span>
      </div>
    </>
  )
}

function HaystackScene() {
  const files = ['notes.txt', 'app.log', 'README.md', 'config.yml', 'deploy.sh', 'error.log', 'data.csv', 'backup.sh', 'access.log']
  const hitIndex = 5
  return (
    <>
      <div className="hay">
        {files.map((n, i) => (
          <div className={'hay-file' + (i === hitIndex ? ' hit' : '')} key={n} style={{ animationDelay: `${i * 0.18}s` }}>
            {n}
            {i === hitIndex && <span className="hay-glass">?</span>}
          </div>
        ))}
      </div>
      <div className="scene-badge">
        <span>MATCHES</span>
        <b className="blink">?</b>
      </div>
    </>
  )
}

function EditorScene() {
  const lines = ['Launch checklist', '- todo: write the privacy page', '- TODO: tell marketing the date', '- done: buy the domain']
  return (
    <>
      <div className="doc-win">
        <div className="doc-title">nano notes.txt</div>
        <div className="edit-view">
          {lines.map((l, i) => (
            <div className={'edit-line' + (i === 2 ? ' changed' : '')} key={i}>
              {l}
              {i === 2 && <span className="edit-cursor blink" />}
            </div>
          ))}
        </div>
      </div>
      <div className="scene-badge">
        <span>SAVED</span>
        <b className="blink">?</b>
      </div>
    </>
  )
}

function PipelineScene() {
  const stages = ['sort', 'uniq -c', 'sort -rn']
  return (
    <div className="pipe-row">
      <div className="pipe-stage pipe-source">raw.txt</div>
      {stages.flatMap((s, i) => [
        <span className="pipe-arrow" key={`a${i}`}>
          →
        </span>,
        <div className="pipe-stage" key={s} style={{ animationDelay: `${i * 0.3}s` }}>
          {s}
        </div>,
      ])}
      <span className="pipe-arrow">→</span>
      <div className="pipe-stage pipe-result">?</div>
    </div>
  )
}

function LocksScene() {
  const users = ['dev', 'alice', 'root']
  const files = ['notes.txt', 'deploy.sh', '/etc/passwd']
  return (
    <>
      <div className="lock-col">
        {users.map((u, i) => (
          <div className="lock-user" key={u} style={{ animationDelay: `${i * 0.3}s` }}>
            {u}
          </div>
        ))}
      </div>
      <span className="pipe-arrow">→</span>
      <div className="lock-col">
        {files.map((f, i) => (
          <div className="lock-file" key={f} style={{ animationDelay: `${i * 0.3}s` }}>
            {f}
            <span className="lock-q blink">r w x ?</span>
          </div>
        ))}
      </div>
    </>
  )
}

function TasksScene() {
  const rows = [
    ['1204', 'node', 2],
    ['412', 'nginx', 1],
    ['1530', 'node', 88],
    ['640', 'cron', 1],
    ['812', 'sshd', 1],
  ]
  return (
    <>
      <div className="doc-win">
        <div className="doc-title">what is running?</div>
        <div className="proc-list">
          {rows.map(([pid, name, cpu]) => (
            <div className={'proc-row' + (cpu > 50 ? ' hit' : '')} key={pid}>
              <span>{pid}</span>
              <b>{name}</b>
              <div className="proc-bar">
                <i style={{ width: `${cpu}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="scene-badge">
        <span>CPU HOG</span>
        <b className="blink">?</b>
      </div>
    </>
  )
}

function ServicesScene() {
  const units = ['nginx', 'webapp', 'report']
  return (
    <>
      <div className="lock-col">
        <div className="lock-user">power on</div>
      </div>
      <span className="pipe-arrow">→</span>
      <div className="lock-col">
        {units.map((u, i) => (
          <div className="lock-file" key={u} style={{ animationDelay: `${i * 0.3}s` }}>
            {u}
            <span className="lock-q blink">running?</span>
          </div>
        ))}
      </div>
    </>
  )
}

function GaugesScene() {
  const rows = [
    ['CPU', 89],
    ['MEM', 38],
    ['DISK', 81],
    ['SWAP', 2],
  ]
  return (
    <>
      <div className="doc-win">
        <div className="doc-title">which one is it?</div>
        <div className="proc-list">
          {rows.map(([name, pct]) => (
            <div className={'proc-row' + (pct > 80 ? ' hit' : '')} key={name}>
              <span />
              <b>{name}</b>
              <div className="proc-bar">
                <i style={{ width: `${pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="scene-badge">
        <span>SLOW BECAUSE OF</span>
        <b className="blink">?</b>
      </div>
    </>
  )
}

function ClockScene() {
  const jobs = ['backup.sh', 'report.sh']
  return (
    <>
      <div className="lock-col">
        <div className="lock-user">02:30</div>
      </div>
      <span className="pipe-arrow">→</span>
      <div className="lock-col">
        {jobs.map((j, i) => (
          <div className="lock-file" key={j} style={{ animationDelay: `${i * 0.3}s` }}>
            {j}
            <span className="lock-q blink">who runs it?</span>
          </div>
        ))}
      </div>
    </>
  )
}

function PackagesScene() {
  const ways = ['htop-setup.exe ?', 'apt install htop ?']
  return (
    <>
      <div className="lock-col">
        <div className="lock-user">htop</div>
      </div>
      <span className="pipe-arrow">←</span>
      <div className="lock-col">
        {ways.map((w, i) => (
          <div className="lock-file" key={w} style={{ animationDelay: `${i * 0.3}s` }}>
            {w}
            <span className="lock-q blink">which way?</span>
          </div>
        ))}
      </div>
    </>
  )
}

function DrivesScene() {
  const rows = [
    ['sda  /', 100],
    ['sdb  ?', 6],
  ]
  return (
    <>
      <div className="doc-win">
        <div className="doc-title">lsblk</div>
        <div className="proc-list">
          {rows.map(([name, pct]) => (
            <div className={'proc-row' + (pct < 10 ? ' hit' : '')} key={name}>
              <span />
              <b>{name}</b>
              <div className="proc-bar">
                <i style={{ width: `${pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="scene-badge">
        <span>SDB MOUNTED ON</span>
        <b className="blink">?</b>
      </div>
    </>
  )
}

function DotfileScene() {
  const tabs = [
    ['terminal 1', 'll \u2713'],
    ['terminal 2', 'll: not found'],
  ]
  return (
    <>
      <div className="lock-col">
        {tabs.map(([name, result], i) => (
          <div className="lock-file" key={name} style={{ animationDelay: `${i * 0.3}s` }}>
            {name}
            <span className={i ? 'lock-q blink' : undefined}>{result}</span>
          </div>
        ))}
      </div>
    </>
  )
}

function NetworkScene() {
  const hops = ['router', 'DNS', 'server']
  return (
    <div className="pipe-row">
      <div className="pipe-stage pipe-source">this PC</div>
      {hops.flatMap((h, i) => [
        <span className="pipe-arrow" key={`a${i}`}>
          →
        </span>,
        <div className="pipe-stage" key={h} style={{ animationDelay: `${i * 0.3}s` }}>
          {h}
        </div>,
      ])}
      <span className="pipe-arrow">→</span>
      <div className="pipe-stage pipe-result">?</div>
    </div>
  )
}

export default function ProblemScene({ lessonId, speed, paused }) {
  const scene = SCENES[lessonId] ?? 'question'
  return (
    <div className={'scene' + (paused ? ' paused' : '')} style={{ '--speed': speed }}>
      {scene === 'system' && <SystemScene />}
      {scene === 'lost' && <LostScene />}
      {scene === 'hidden' && <HiddenScene />}
      {scene === 'reading' && <ReadingScene />}
      {scene === 'messy' && <MessyScene />}
      {scene === 'links' && <LinksScene />}
      {scene === 'parcel' && <ParcelScene />}
      {scene === 'haystack' && <HaystackScene />}
      {scene === 'editor' && <EditorScene />}
      {scene === 'pipeline' && <PipelineScene />}
      {scene === 'locks' && <LocksScene />}
      {scene === 'tasks' && <TasksScene />}
      {scene === 'services' && <ServicesScene />}
      {scene === 'gauges' && <GaugesScene />}
      {scene === 'clock' && <ClockScene />}
      {scene === 'packages' && <PackagesScene />}
      {scene === 'drives' && <DrivesScene />}
      {scene === 'dotfile' && <DotfileScene />}
      {scene === 'network' && <NetworkScene />}
      {scene === 'question' && <div className="q-big">?</div>}
      <div className="scene-cap">{CAPTIONS[scene]}</div>
    </div>
  )
}
