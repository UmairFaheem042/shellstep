import { useEffect, useRef } from 'react'
import { Out, Prompt } from './TermParts'

// The Watch-mode terminal body. The card around it (title, buttons, stats) is in LessonView.
// `ghost` is an optional { host, note } for a step that has no command yet: the prompt shows an
// unknown host and a comment line, like "dev@???:~$  # Which system is this?".
export default function Terminal({ lines, cwd, user = 'dev', activeStep, busy = false, ghost = null }) {
  const bodyRef = useRef(null)

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight
  }, [lines.length, busy])

  const showGhost = ghost && lines.length === 0

  return (
    <div className="terminal">
      <div className="terminal-fill">
        <div className="terminal-body" ref={bodyRef}>
          {lines.map((l, i) => (
            <div key={i} className={'term-block' + (l.stepIndex === activeStep ? ' is-new' : '')}>
              <div>
                <Prompt cwd={l.cwd} user={l.user} /> <span className="cmd">{l.cmd}</span>
              </div>
              {l.out.map((o, j) => (
                <Out key={j} line={o} />
              ))}
            </div>
          ))}
          {!busy && (
            <div>
              <Prompt cwd={cwd} user={user} host={showGhost ? ghost.host : undefined} />
              <span className="cursor" />
            </div>
          )}
          {showGhost && ghost.note && <div className="note-line"># {ghost.note}</div>}
        </div>
      </div>
    </div>
  )
}
