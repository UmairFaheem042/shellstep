import { Navigate, useParams } from 'react-router-dom'
import { getLesson } from '../data/course'
import useLocalStorage from '../hooks/useLocalStorage'
import Sidebar from '../components/Sidebar'
import LessonView from '../components/LessonView'

export default function Learn() {
  const { lessonId } = useParams()
  const lesson = getLesson(lessonId)
  const [progress, setProgress] = useLocalStorage('shellstep:progress', {})

  if (!lesson) return <Navigate to="/learn" replace />

  return (
    <main className="learn-grid">
      <Sidebar activeId={lesson.id} progress={progress} />
      <LessonView key={lesson.id} lesson={lesson} progress={progress} setProgress={setProgress} />
    </main>
  )
}