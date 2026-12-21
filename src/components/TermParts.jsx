// Shared bits for the two terminals

export function Prompt({ cwd, user = 'dev', host = 'linux' }) {
  return (
    <span className="prompt">
      {user}@{host}:<b>{cwd}</b>
      {user === 'root' ? '#' : '$'}
    </span>
  )
}

// A line is a plain string, or an array of { t, c } coloured segments
export function Out({ line }) {
  if (typeof line === 'string') {
    return <div className="out">{line === '' ? '\u00a0' : line}</div>
  }
  return (
    <div className="out">
      {line.map((s, i) => (
        <span key={i} className={s.c ? 'c-' + s.c : undefined}>
          {s.t}
        </span>
      ))}
    </div>
  )
}
