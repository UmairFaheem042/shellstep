import { useEffect, useRef, useState } from 'react'
import { Link, useMatch } from 'react-router-dom'
import { Moon, Search, Sun } from 'lucide-react'
import { allLessons, isDone } from '../data/course'
import BuiltBy from './BuiltBy'
import LessonPicker from './LessonPicker'
import LogoMark from './LogoMark'
import SearchPalette from './SearchPalette'

export default function Header({ progress }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('shellstep:theme') || 'light')
  const [searching, setSearching] = useState(false)
  const fadeTimer = useRef(null)
  const match = useMatch('/learn/:lessonId')
  const onLearn = !!match
  const doneCount = allLessons.filter((l) => isDone(l, progress)).length

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('shellstep:theme', theme)
  }, [theme])

  // Light <-> dark: the class makes every colour ease over for a moment (see "theme-fade" in index.css).
  // It is added only on a click, so the first paint of the page never animates.
  const toggleTheme = () => {
    const root = document.documentElement
    root.classList.add('theme-fade')
    clearTimeout(fadeTimer.current)
    fadeTimer.current = setTimeout(() => root.classList.remove('theme-fade'), 500)
    setTheme((t) => (t === 'light' ? 'dark' : 'light'))
  }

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
        <LogoMark className="brand-mark" />
        <span className="brand-text">
          shell<span>step</span>
        </span>
      </Link>

      {/* the lesson picker only belongs on the Learn pages */}
      {onLearn && (
        <LessonPicker key={match?.params.lessonId} lessonId={match?.params.lessonId} progress={progress} />
      )}

      <div className="header-right">
        {onLearn && (
          <span className="header-progress">
            {doneCount} of {allLessons.length} lessons done
          </span>
        )}
        <button className="btn search-btn" onClick={() => setSearching(true)}>
          <Search size={16} className="search-ico" aria-label="Search" /> <span className="search-label">Search</span> <kbd>Ctrl K</kbd>
        </button>
        {/* one button that goes to the other page: Cheatsheets from a lesson, Learn from anywhere else */}
        <Link to={onLearn ? '/cheatsheets' : '/learn'} className="btn">
          {onLearn ? 'Cheatsheets' : 'Learn'}
        </Link>
        <button
          className="icon-btn"
          aria-label="Toggle dark mode"
          onClick={toggleTheme}
        >
          {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
        </button>
        {/* last, so its popover opens leftwards and never runs off the right edge of the screen */}
        <BuiltBy />
      </div>

      {searching && <SearchPalette onClose={() => setSearching(false)} />}
    </header>
  )
}
