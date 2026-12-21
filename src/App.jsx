import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Header from './components/Header'
import Learn from './pages/Learn'
const Cheatsheets = lazy(() => import('./pages/Cheatsheets'))
const About = lazy(() => import('./pages/About'))
import useLocalStorage from './hooks/useLocalStorage'
import { getLesson } from './data/course'

const FIRST_LESSON = 'introduction-to-linux'

// First visit: the first lesson. Later visits: the lesson you were last on.
function LearnIndex() {
  let last = null
  try {
    last = JSON.parse(localStorage.getItem('shellstep:last'))
  } catch {
    /* storage unavailable or not JSON */
  }
  return <Navigate to={`/learn/${getLesson(last) ? last : FIRST_LESSON}`} replace />
}

export default function App() {
  // progress lives here so the header ("2 of 19 lessons done") and the lesson page stay in step
  const [progress, setProgress] = useLocalStorage('shellstep:progress', {})

  return (
    <>
      <Header progress={progress} />
      <Suspense fallback={null}>
      <Routes>
        <Route path="/learn" element={<LearnIndex />} />
        <Route path="/learn/:lessonId" element={<Learn setProgress={setProgress} />} />
        <Route path="/cheatsheets" element={<Cheatsheets />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={<Navigate to="/learn" replace />} />
      </Routes>
      </Suspense>
    </>
  )
}
