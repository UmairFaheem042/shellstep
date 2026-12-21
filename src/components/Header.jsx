import { useEffect, useState } from 'react'
import { Link, useMatch } from 'react-router-dom'
import { Moon, Search, Sun } from 'lucide-react'
import { allLessons, isDone } from '../data/course'
import LessonPicker from './LessonPicker'
import SearchPalette from './SearchPalette'

export default function Header({ progress }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('shellstep:theme') || 'light')
  const [searching, setSearching] = useState(false)
  const match = useMatch('/learn/:lessonId')
  const onCheatsheets = useMatch('/cheatsheets')
  const doneCount = allLessons.filter((l) => isDone(l, progress)).length

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('shellstep:theme', theme)
  }, [theme])

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearching((s) => !s)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <header className="app-header">
      <Link to="/learn" className="brand" aria-label="shellstep home">
        shell<span>step</span>
      </Link>

      {/* the lesson picker only belongs on the Learn pages */}
      {!onCheatsheets && (
        <LessonPicker key={match?.params.lessonId} lessonId={match?.params.lessonId} progress={progress} />
      )}

      <div className="header-right">
        <span className="header-progress">
          {doneCount} of {allLessons.length} lessons done
        </span>
        <button className="btn search-btn" onClick={() => setSearching(true)}>
          <Search size={16} className="search-ico" aria-label="Search" /> <span className="search-label">Search</span> <kbd>Ctrl K</kbd>
        </button>
        {/* one button that always goes to the other page: Cheatsheets from a lesson, Learn from the cheatsheets */}
        <Link to={onCheatsheets ? '/learn' : '/cheatsheets'} className="btn">
          {onCheatsheets ? 'Learn' : 'Cheatsheets'}
        </Link>
        <button
          className="icon-btn"
          aria-label="Toggle dark mode"
          onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        >
          {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
        </button>
      </div>

      {searching && <SearchPalette onClose={() => setSearching(false)} />}
    </header>
  )
}
