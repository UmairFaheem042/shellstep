// One animated scene per lesson for the PROBLEM step.
// To add a scene for a new lesson, add its id to SCENES and a caption to CAPTIONS.

const SCENES = {
  'introduction-to-linux': 'system',
  'paths-and-navigation': 'lost',
  'listing-files': 'hidden',
}

const CAPTIONS = {
  system: 'You are at a prompt, but what is actually behind it?',
  lost: 'Every command runs from somewhere. Which directory is this?',
  hidden: 'ls shows some names, but is that everything?',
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

export default function ProblemScene({ lessonId, speed, paused }) {
  const scene = SCENES[lessonId] ?? 'question'
  return (
    <div className={'scene' + (paused ? ' paused' : '')} style={{ '--speed': speed }}>
      {scene === 'system' && <SystemScene />}
      {scene === 'lost' && <LostScene />}
      {scene === 'hidden' && <HiddenScene />}
      {scene === 'question' && <div className="q-big">?</div>}
      <div className="scene-cap">{CAPTIONS[scene]}</div>
    </div>
  )
}