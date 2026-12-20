import { useEffect, useRef } from 'react'
import { Out, Prompt } from './TermParts'

export default function Terminal({ lines, cwd, user = 'dev', activeStep, busy = false }) {
  const bodyRef = useRef(null)

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight
  }, [lines.length, busy])

  return (
    <div className="terminal">
      <div className="terminal-bar">
        <span className="dot r" />
        <span className="dot y" />
        <span className="dot g" />
        <span className="terminal-title">{user}@linux: watching</span>
      </div>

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
            <Prompt cwd={cwd} user={user} />
            <span className="cursor" />
          </div>
        )}
      </div>
    </div>
  )
}