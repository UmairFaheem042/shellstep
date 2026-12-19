import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Check, Clock, Eye, Layers, ListChecks,
  Pause, Play, RotateCcw, Sparkles, Terminal as TerminalIcon,
} from 'lucide-react'
import { getModuleOf, nextLesson } from '../data/course'
import { createShell, simulate } from '../engine/shell'
import { toDisplay } from '../engine/fs'
import useLocalStorage from '../hooks/useLocalStorage'
import Terminal from './Terminal'
import TryTerminal from './TryTerminal'
import FileTree from './FileTree'

function Notes({ lessonId }) {
  const [text, setText] = useLocalStorage(`shellstep:notes:${lessonId}`, '')
  return (
    <textarea
      className="notes"
      value={text}
      onChange={(e) => setText(e.target.value)}
      placeholder="Your notes for this lesson…"
    />
  )
}

export default function LessonView({ lesson, progress, setProgress }) {
  const navigate = useNavigate()
  const total = lesson.steps.length
  const hasSteps = total > 0
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [mode, setMode] = useState('watch') // 'watch' | 'try'
  const [shell, setShell] = useState(() => createShell())
  const [sandboxKey, setSandboxKey] = useState(0)
  const [, force] = useReducer((x) => x + 1, 0)

  const atEnd = step >= total - 1
  const next = nextLesson(lesson.id)
  const mod = getModuleOf(lesson.id)
  const lessonNo = mod.lessons.findIndex((l) => l.id === lesson.id) + 1
  const suggestions = lesson.suggestions ?? ['pwd', 'ls', 'help']

  const goNext = useCallback(() => setStep((s) => Math.min(s + 1, total - 1)), [total])
  const goBack = useCallback(() => setStep((s) => Math.max(s - 1, 0)), [])
  const replay = useCallback(() => {
    setStep(0)
    setPlaying(false)
  }, [])
  const togglePlay = useCallback(() => {
    if (atEnd) {
      setStep(0)
      setPlaying(true)
    } else {
      setPlaying((p) => !p)
    }
  }, [atEnd])
  const switchMode = (m) => {
    setMode(m)
    setPlaying(false)
  }
  const resetSandbox = () => {
    setShell(createShell())
    setSandboxKey((k) => k + 1)
  }

  // remember the furthest step reached
  useEffect(() => {
    if (!hasSteps) return
    setProgress((p) => ((p[lesson.id] ?? -1) >= step ? p : { ...p, [lesson.id]: step }))
  }, [step, hasSteps, lesson.id, setProgress])

  // autoplay
  useEffect(() => {
    if (!playing) return
    if (atEnd) {
      setPlaying(false)
      return
    }
    const t = setTimeout(goNext, 3500)
    return () => clearTimeout(t)
  }, [playing, step, atEnd, goNext])

  // keyboard shortcuts (watch mode only)
  useEffect(() => {
    if (!hasSteps || mode !== 'watch') return
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const tag = e.target.tagName
      if (tag === 'TEXTAREA' || tag === 'INPUT') return
      if (e.key === 'ArrowRight') goNext()
      else if (e.key === 'ArrowLeft') goBack()
      else if (e.key.toLowerCase() === 'r') replay()
      else if (e.key === ' ') {
        e.preventDefault()
        togglePlay()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hasSteps, mode, goNext, goBack, replay, togglePlay])

  // Watch mode: replay every command up to the current step through the engine
  const sim = useMemo(() => simulate(lesson.steps, step), [lesson.steps, step])
  const stats = useMemo(() => {
    const out = {}
    lesson.steps.slice(0, step + 1).forEach((s) => Object.assign(out, s.stats))
    return out
  }, [lesson.steps, step])

  const reached = Math.max(progress[lesson.id] ?? -1, step)
  const current = lesson.steps[step]

  const onPrimary = () => {
    if (!atEnd) goNext()
    else if (next) navigate(`/learn/${next.id}`)
  }
  const primaryLabel = !atEnd
    ? `Next: ${lesson.steps[step + 1].label}`
    : next
      ? `Next lesson: ${next.title}`
      : 'Finished'

  return (
    <>
      <section className="center-col">
        <div>
          <div className="crumb">
            {mod.num}. {mod.title} / Lesson {lessonNo} of {mod.lessons.length}
          </div>
          <div className="lesson-head">
            <h1>{lesson.title}</h1>
            <div className="badges">
              <span className="badge green"><Clock size={13} /> {lesson.time}</span>
              <span className="badge blue"><Layers size={13} /> {lesson.level}</span>
              {hasSteps && <span className="badge purple"><ListChecks size={13} /> {total} steps</span>}
            </div>
          </div>
          <p className="lesson-summary">{lesson.summary}</p>
        </div>

        <div className="stage-card">
          {hasSteps ? (
            <>
              <div className="stage-top">
                <div className="stats">
                  {mode === 'watch' ? (
                    lesson.statLabels.map((label) => (
                      <div className="stat" key={label}>
                        <div className="stat-label">{label}</div>
                        <div className="stat-value">{stats[label] ?? '?'}</div>
                      </div>
                    ))
                  ) : (
                    <>
                      <div className="stat">
                        <div className="stat-label">CURRENT DIR</div>
                        <div className="stat-value">{shell.cwd}</div>
                      </div>
                      <div className="stat">
                        <div className="stat-label">COMMANDS RUN</div>
                        <div className="stat-value">{shell.count}</div>
                      </div>
                    </>
                  )}
                </div>

                <div className="stage-actions">
                  <div className="seg">
                    <button className={mode === 'watch' ? 'on' : ''} onClick={() => switchMode('watch')}>
                      <Eye size={14} /> Watch
                    </button>
                    <button className={mode === 'try' ? 'on' : ''} onClick={() => switchMode('try')}>
                      <TerminalIcon size={14} /> Try it
                    </button>
                  </div>
                  {mode === 'watch' ? (
                    <>
                      <button className="btn btn-sm" onClick={replay}>
                        <RotateCcw size={14} /> Replay
                      </button>
                      <button className="btn btn-sm btn-primary" onClick={togglePlay}>
                        {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? 'Pause' : 'Play'}
                      </button>
                    </>
                  ) : (
                    <button className="btn btn-sm" onClick={resetSandbox}>
                      <RotateCcw size={14} /> Reset
                    </button>
                  )}
                </div>
              </div>

              <div className="stage-body">
                <FileTree
                  root={mode === 'watch' ? sim.fs : shell.fs}
                  cwd={mode === 'watch' ? sim.cwd : shell.cwd}
                />
                {mode === 'watch' ? (
                  <Terminal lines={sim.lines} cwd={toDisplay(sim.cwd)} activeStep={step} />
                ) : (
                  <TryTerminal key={sandboxKey} shell={shell} suggestions={suggestions} onRun={force} />
                )}
              </div>
            </>
          ) : (
            <div className="coming-soon">
              <h2>This lesson is coming soon</h2>
              <p>The lessons are being built one at a time. Take notes on the right in the meantime.</p>
            </div>
          )}
        </div>

        {hasSteps && (
          <div className="steps-card">
            <div className="steps-top">
              <span>IN THIS LESSON</span>
              <span>Step {step + 1} of {total}</span>
            </div>
            <div className="stepper">
              {lesson.steps.map((s, i) => (
                <button
                  key={i}
                  className={'step-dot' + (i === step ? ' active' : '') + (i < step ? ' done' : '')}
                  onClick={() => setStep(i)}
                >
                  <span className="step-circle">{i < step ? <Check size={14} /> : i + 1}</span>
                  <span className="step-label">{s.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <aside className="right-col">
        {hasSteps && (
          <div className="panel step-panel">
            <div className="panel-top">
              <span>STEP {step + 1} / {total}</span>
              <span className={'tag tag-' + current.badge.toLowerCase()}>{current.badge}</span>
            </div>
            <h2>{current.title}</h2>
            {current.body.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {current.keyIdea && (
              <div className="keyidea">
                <Sparkles size={18} />
                <div>
                  <div className="keyidea-label">KEY IDEA</div>
                  <p>{current.keyIdea}</p>
                </div>
              </div>
            )}
            <div className="spacer" />
            <div className="btn-row">
              <button className="btn" onClick={goBack} disabled={step === 0}>
                <ArrowLeft size={14} /> Back
              </button>
              <button className="btn btn-primary" onClick={onPrimary} disabled={atEnd && !next}>
                {primaryLabel} <ArrowRight size={14} />
              </button>
            </div>
            <div className="shortcuts">← → step · R replay · Space play/pause</div>
          </div>
        )}

        {hasSteps && (
          <div className="panel">
            <h3>YOU'LL LEARN</h3>
            <ul className="learn-list">
              {lesson.learn.map((item) => (
                <li key={item.text} className={reached >= item.at ? 'done' : ''}>
                  <span className="box"><Check size={10} strokeWidth={3} /></span>
                  {item.text}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="panel">
          <h3>NOTES</h3>
          <Notes lessonId={lesson.id} />
        </div>
      </aside>
    </>
  )
}