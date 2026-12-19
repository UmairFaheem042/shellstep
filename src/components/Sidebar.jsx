import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronDown, ChevronRight, Folder } from 'lucide-react'
import { allLessons, isDone, modules } from '../data/course'

export default function Sidebar({ activeId, progress }) {
  const activeModule = modules.find((m) => m.lessons.some((l) => l.id === activeId))?.id
  const [open, setOpen] = useState(() => ({ [activeModule]: true }))

  useEffect(() => {
    setOpen((o) => ({ ...o, [activeModule]: true }))
  }, [activeModule])

  const toggle = (id) => setOpen((o) => ({ ...o, [id]: !o[id] }))
  const doneCount = allLessons.filter((l) => isDone(l, progress)).length

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <Folder size={20} fill="currentColor" />
        <b>Course</b>
        <span className="count">{allLessons.length} lessons</span>
      </div>

      <div className="sidebar-scroll">
        {modules.map((m) => {
          const done = m.lessons.filter((l) => isDone(l, progress)).length
          return (
            <div key={m.id}>
              <button className="module-head" onClick={() => toggle(m.id)}>
                {open[m.id] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <Folder size={16} color={m.color} fill={m.color} />
                <span>
                  <span className="mod-num">{m.num}.</span> {m.title}
                </span>
                <span className="mod-done">
                  {done}/{m.lessons.length}
                </span>
              </button>

              {open[m.id] && (
                <div className="lesson-list">
                  {m.lessons.map((l) => (
                    <Link
                      key={l.id}
                      to={`/learn/${l.id}`}
                      className={'lesson-link' + (l.id === activeId ? ' active' : '')}
                    >
                      <span className={'check-circle' + (isDone(l, progress) ? ' done' : '')}>
                        <Check size={10} strokeWidth={3} />
                      </span>
                      {l.title}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="progress-card">
        <div className="row">
          <span>PROGRESS</span>
          <span>
            {doneCount} / {allLessons.length}
          </span>
        </div>
        <div className="bar">
          <i style={{ width: `${(doneCount / allLessons.length) * 100}%` }} />
        </div>
      </div>
    </aside>
  )
}