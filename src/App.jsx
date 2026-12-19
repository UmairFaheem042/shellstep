import { Routes, Route, Navigate } from 'react-router-dom'
import Header from './components/Header'
import Learn from './pages/Learn'
import Cheatsheets from './pages/Cheatsheets'

export default function App() {
  return (
    <>
      <Header />
      <Routes>
        <Route path="/learn" element={<Navigate to="/learn/paths-and-navigation" replace />} />
        <Route path="/learn/:lessonId" element={<Learn />} />
        <Route path="/cheatsheets" element={<Cheatsheets />} />
        <Route path="*" element={<Navigate to="/learn" replace />} />
      </Routes>
    </>
  )
}