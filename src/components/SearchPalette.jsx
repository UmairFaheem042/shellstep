import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { allLessons, getModuleOf } from '../data/course'

// Ctrl+K search over lessons: title, summary, module, step names and the commands each lesson runs.
const index = allLessons.map((l) => {
  const cmds = new Set()
  l.steps.forEach((s) => (s.terminal ?? []).forEach((t) => cmds.add(t.cmd.trim().split(/\s+/)[0])))
  const mod = getModuleOf(l.id)
  return {
    lesson: l,
    mod,
    cmds: [...cmds],
    hay: [l.title, l.summary, mod.title, ...l.steps.map((s) => s.label), ...cmds].join(' ').toLowerCase(),
  }
})

export default function SearchPalette({ onClose }) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const navigate = useNavigate()
  const inputRef = useRef(null)

  useEffect(() => inputRef.current?.focus(), [])

  const results = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return index
    return index.filter((r) => words.every((w) => r.hay.includes(w)))
  }, [q])

  const go = (r) => {
    if (!r) return
    navigate(`/learn/${r.lesson.id}`)
    onClose()
  }

  const onKeyDown = (e) => {
    if (e.key === 'Escape') onClose()
    else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSel((s) => Math.min(s + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSel((s) => Math.max(s - 1, 0))
    } else if (e.key === 'Enter') go(results[sel])
  }

  return (
    <div className="palette-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-label="Search lessons">
        <div className="palette-input">
          <Search size={18} />
          <input
            ref={inputRef}
            value={q}
            placeholder="Search lessons and commands, for example grep"
            onChange={(e) => {
              setQ(e.target.value)
              setSel(0)
            }}
            onKeyDown={onKeyDown}
          />
        </div>
        {results.length ? (
          <ul className="palette-list">
            {results.map((r, i) => (
              <li
                key={r.lesson.id}
                className={'palette-item' + (i === sel ? ' on' : '')}
                onMouseEnter={() => setSel(i)}
                onClick={() => go(r)}
              >
                <b>{r.lesson.title}</b>
                <span>
                  {r.mod.title}
                  {r.cmds.length ? ` · ${r.cmds.slice(0, 6).join(', ')}` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="palette-empty">No lesson matches "{q}".</div>
        )}
        <div className="palette-foot">↑ ↓ to move · Enter to open · Esc to close</div>
      </div>
    </div>
  )
}
