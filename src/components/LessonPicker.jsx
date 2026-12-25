import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronDown, ChevronRight } from 'lucide-react'
import { getModuleOf, isDone, modules } from '../data/course'

// The pill in the middle of the header: "Foundations · Lesson 1 of 3". It opens the course
// contents. Only one module is open at a time. The header gives it key={lessonId}, so it starts
// closed, with the current module open, on every lesson change.
export default function LessonPicker({ lessonId, progress }) {
  const mod = lessonId ? getModuleOf(lessonId) : null
  const [open, setOpen] = useState(false)
  const [openMod, setOpenMod] = useState(mod?.id)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const lessonNo = mod ? mod.lessons.findIndex((l) => l.id === lessonId) + 1 : 0
  const label = mod ? `${mod.title} · Lesson ${lessonNo} of ${mod.lessons.length}` : 'Choose a lesson'

  return (
    <div className="picker" ref={ref}>
      <button className="btn picker-btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        {label} <ChevronDown size={15} />
      </button>

      {open && (
        <div className="picker-pop">
          {modules.map((m) => {
            const done = m.lessons.filter((l) => isDone(l, progress)).length
            const isOpen = openMod === m.id
            return (
              <div key={m.id}>
                <button className="pick-mod" aria-expanded={isOpen} onClick={() => setOpenMod(isOpen ? null : m.id)}>
                  <i className="dot" style={{ background: m.color }} />
                  {m.num}. {m.title}
                  <span className="count">
                    {done}/{m.lessons.length}
                  </span>
                  <ChevronRight size={15} className="pick-chev" />
                </button>
                <div className={'pick-collapse' + (isOpen ? ' open' : '')}>
                  <div className="pick-clip">
                    <div className="pick-lessons">
                      {m.lessons.map((l) => (
                        <Link
                          key={l.id}
                          to={`/learn/${l.id}`}
                          className={'pick-lesson' + (l.id === lessonId ? ' active' : '')}
                        >
                          <span className={'check-circle' + (isDone(l, progress) ? ' done' : '')}>
                            <Check size={11} strokeWidth={3} />
                          </span>
                          {l.title}
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
