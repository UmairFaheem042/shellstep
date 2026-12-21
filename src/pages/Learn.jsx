import { useEffect } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { getLesson } from '../data/course'
import LessonView from '../components/LessonView'

export default function Learn({ setProgress }) {
  const { lessonId } = useParams()
  const lesson = getLesson(lessonId)

  // remember where you were, so the next visit to /learn opens this lesson
  useEffect(() => {
    if (lesson) localStorage.setItem('shellstep:last', JSON.stringify(lesson.id))
  }, [lesson])

  if (!lesson) return <Navigate to="/learn" replace />

  return (
    <main className="learn">
      <LessonView key={lesson.id} lesson={lesson} setProgress={setProgress} />
    </main>
  )
}
