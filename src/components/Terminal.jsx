import { useEffect, useRef } from 'react'

export default function Terminal({ lines, cwd, activeStep, user = 'dev', host = 'linux' }) {
  const bodyRef = useRef(null)

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight
  }, [lines.length])

  return (
    <div className="terminal">
      <div className="terminal-bar">
        <span className="dot r" />
        <span className="dot y" />
        <span className="dot g" />
        <span className="terminal-title">
          {user}@{host}
        </span>
      </div>

      <div className="terminal-body" ref={bodyRef}>
        {lines.map((l, i) => (
          <div key={i} className={'term-block' + (l.stepIndex === activeStep ? ' is-new' : '')}>
            <div>
              <span className="prompt">
                {user}@{host}:<b>{l.cwd}</b>$
              </span>{' '}
              <span className="cmd">{l.cmd}</span>
            </div>
            {(l.out || []).map((o, j) => (
              <div className="out" key={j}>
                {o}
              </div>
            ))}
          </div>
        ))}

        <div>
          <span className="prompt">
            {user}@{host}:<b>{cwd}</b>$
          </span>
          <span className="cursor" />
        </div>
      </div>
    </div>
  )
}