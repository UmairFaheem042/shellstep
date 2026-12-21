import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, Copy, Folder, Search, X } from 'lucide-react'
import { modules } from '../data/course'
import { cheatsheets } from '../data/cheatsheets'

const across = [
  { title: 'Commands by task', text: 'Find the command for what you want to do.' },
  { title: 'Which one do I pick?', text: 'hard link or symlink, less or cat, kill or kill -9.' },
  { title: 'Permissions', text: 'rwx, octal numbers and common chmod values.' },
  { title: 'Cron and signals', text: 'Schedule syntax and the signals worth knowing.' },
]

// Clipboard API where the browser allows it (HTTPS or localhost), else the old textarea trick.
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      ta.remove()
    }
  }
}

// Every query word must appear in the command, its description, its group or its module name.
function buildCards(query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return modules
    .map((m) => {
      const groups = (cheatsheets[m.id] ?? [])
        .map((g) => ({
          title: g.title,
          rows: g.rows.filter(([cmd, text]) => {
            const hay = `${cmd} ${text} ${g.title} ${m.title}`.toLowerCase()
            return words.every((w) => hay.includes(w))
          }),
        }))
        .filter((g) => g.rows.length)
      return { mod: m, groups, count: groups.reduce((n, g) => n + g.rows.length, 0) }
    })
    .filter((c) => c.groups.length)
}

export default function Cheatsheets() {
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState(null) // the command that was just copied
  const timer = useRef(null)
  const searching = query.trim() !== ''

  useEffect(() => () => clearTimeout(timer.current), [])

  const cards = useMemo(() => buildCards(query), [query])
  const total = cards.reduce((n, c) => n + c.count, 0)

  const copy = async (moduleId, cmd) => {
    if (!(await copyText(cmd))) return
    setCopied(`${moduleId}:${cmd}`)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(null), 1600)
  }

  return (
    <main className="page">
      <div className="eyebrow">Cheatsheets</div>
      <h1 className="page-title">The course on a page</h1>
      <p className="page-sub">
        The commands, the trade-offs and the numbers of each module on one page, for when you know it but
        need it in front of you.
      </p>

      <div className="sheet-search">
        <Search size={18} />
        <input
          type="search"
          value={query}
          placeholder="Search commands, for example grep, chmod or dig"
          aria-label="Search the cheatsheets"
          onChange={(e) => setQuery(e.target.value)}
        />
        {searching && (
          <button type="button" className="sheet-clear" aria-label="Clear the search" onClick={() => setQuery('')}>
            <X size={16} />
          </button>
        )}
      </div>

      <h3 className="section-label">BY MODULE</h3>
      <p className="sheet-count" role="status">
        {searching
          ? `${total} ${total === 1 ? 'command' : 'commands'} in ${cards.length} ${cards.length === 1 ? 'module' : 'modules'}`
          : 'Click the copy button next to a command to copy it. Words in CAPITALS are for you to replace.'}
      </p>

      {cards.length ? (
        <div className="sheet-grid">
          {cards.map(({ mod: m, groups, count }) => (
            <section className="sheet-card" key={m.id} aria-labelledby={`sheet-${m.id}`}>
              <div className="sheet-meta">
                <Folder size={16} color={m.color} fill={m.color} /> MODULE {m.num}
              </div>
              <h3 id={`sheet-${m.id}`}>{m.title}</h3>
              <p>{m.blurb}</p>

              {groups.map((g) => (
                <div className="sheet-group" key={g.title}>
                  <h4>{g.title}</h4>
                  <ul>
                    {g.rows.map(([cmd, text]) => (
                      <li className="sheet-row" key={cmd}>
                        <div className="sheet-cmd">
                          <code>{cmd}</code>
                          <span>{text}</span>
                        </div>
                        <button
                          type="button"
                          className={'copy-btn' + (copied === `${m.id}:${cmd}` ? ' done' : '')}
                          aria-label={copied === `${m.id}:${cmd}` ? `Copied ${cmd}` : `Copy ${cmd}`}
                          title={copied === `${m.id}:${cmd}` ? 'Copied' : 'Copy'}
                          onClick={() => copy(m.id, cmd)}
                        >
                          {copied === `${m.id}:${cmd}` ? <Check size={15} /> : <Copy size={15} />}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}

              <div className="sheet-foot">
                <span>
                  {m.lessons.length} {m.lessons.length === 1 ? 'lesson' : 'lessons'}
                  {searching ? ` · ${count} matching` : ''}
                </span>
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="sheet-empty">
          No command matches "{query.trim()}". Try a shorter word, such as the command name.
        </div>
      )}

      {!searching && (
        <>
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
        </>
      )}
    </main>
  )
}
