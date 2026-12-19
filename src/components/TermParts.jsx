// Shared bits for the two terminals

export function Prompt({ cwd }) {
  return (
    <span className="prompt">
      dev@linux:<b>{cwd}</b>$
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