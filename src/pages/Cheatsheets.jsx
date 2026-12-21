import { ArrowRight, Folder } from 'lucide-react'
import { modules } from '../data/course'

const across = [
  { title: 'Commands by task', text: 'Find the command for what you want to do.' },
  { title: 'Which one do I pick?', text: 'hard link or symlink, less or cat, kill or kill -9.' },
  { title: 'Permissions', text: 'rwx, octal numbers and common chmod values.' },
  { title: 'Cron and signals', text: 'Schedule syntax and the signals worth knowing.' },
]

export default function Cheatsheets() {
  return (
    <main className="page">
      <div className="eyebrow">Cheatsheets</div>
      <h1 className="page-title">The course on a page</h1>
      <p className="page-sub">
        The commands, the trade-offs and the numbers of each module on one page, for when you know it but
        need it in front of you.
      </p>

      <h3 className="section-label">BY MODULE</h3>
      <div className="card-grid">
        {modules.map((m) => (
          <div className="sheet-card" key={m.id}>
            <div className="sheet-meta">
              <Folder size={16} color={m.color} fill={m.color} /> MODULE {m.num}
            </div>
            <h3>{m.title}</h3>
            <p>{m.blurb}</p>
            <div className="sheet-foot">
              <span>
                {m.lessons.length} {m.lessons.length === 1 ? 'lesson' : 'lessons'}
              </span>
              <ArrowRight size={14} />
            </div>
          </div>
        ))}
      </div>

      <h3 className="section-label">ACROSS THE COURSE</h3>
      <div className="card-grid">
        {across.map((c) => (
          <div className="sheet-card" key={c.title}>
            <div className="sheet-meta">ACROSS THE COURSE</div>
            <h3>{c.title}</h3>
            <p>{c.text}</p>
            <div className="sheet-foot">
              <span />
              <ArrowRight size={14} />
            </div>
          </div>
        ))}
      </div>
    </main>
  )
}