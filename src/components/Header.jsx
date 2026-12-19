import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { BookOpen, LayoutGrid, Moon, Search, Sun, Terminal } from 'lucide-react'

export default function Header() {
  const [theme, setTheme] = useState(() => localStorage.getItem('shellstep:theme') || 'light')

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('shellstep:theme', theme)
  }, [theme])

  return (
    <header className="app-header">
      <Link to="/learn" className="brand">
        <Terminal size={22} />
        <span>
          Shell<mark>step</mark>
        </span>
      </Link>

      <nav className="nav-tabs">
        <NavLink to="/learn">
          <BookOpen size={16} /> Learn
        </NavLink>
        <NavLink to="/cheatsheets">
          <LayoutGrid size={16} /> Cheatsheets
        </NavLink>
      </nav>

      <div className="header-right">
        <div className="search">
          <Search size={15} />
          <input placeholder="Search lessons & commands…" />
          <kbd>Ctrl K</kbd>
        </div>
        <button
          className="icon-btn"
          aria-label="Toggle dark mode"
          onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        >
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        </button>
      </div>
    </header>
  )
}