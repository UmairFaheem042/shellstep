import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Check, Clock, Eye, Layers, ListChecks,
  Pause, Play, RotateCcw, Sparkles, Terminal as TerminalIcon,
} from 'lucide-react'
import { getModuleOf, nextLesson } from '../data/course'
import { createShell, simulate } from '../engine/shell'
import { toDisplay } from '../engine/fs'
import { buildPlan, captionFor, deriveView, isErrorOutput, progressFrac, recapChips } from '../engine/explain'
import useLocalStorage from '../hooks/useLocalStorage'
import Terminal from './Terminal'
import TryTerminal from './TryTerminal'
import FileTree from './FileTree'
import FlowStage from './FlowStage'
import ProblemScene from './ProblemScene'

const SPEEDS = [0.5, 1, 2]
const SPEED_BASE = 0.5 // the "1x" button runs at half the raw timeline speed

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
  const [running, setRunning] = useState(true) // is the animation moving?
  const [auto, setAuto] = useState(false) // keep going to the next step when one finishes?
  const [mode, setMode] = useState('watch') // 'watch' | 'try'
  const [speedRaw, setSpeed] = useLocalStorage('shellstep:speed', 1)
  const speedSel = SPEEDS.includes(speedRaw) ? speedRaw : 1
  const speed = speedSel * SPEED_BASE
  const [nonce, setNonce] = useState(0) // bump to restart the current step's animation
  const [anim, setAnim] = useState({ id: '', idx: 0 })
  const [shell, setShell] = useState(() => createShell())
  const [sandboxKey, setSandboxKey] = useState(0)
  const [, force] = useReducer((x) => x + 1, 0)

  const atEnd = step >= total - 1
  const next = nextLesson(lesson.id)
  const mod = getModuleOf(lesson.id)
  const lessonNo = mod.lessons.findIndex((l) => l.id === lesson.id) + 1
  const suggestions = lesson.suggestions ?? ['pwd', 'ls', 'help']
  const current = lesson.steps[step]

  /* ---------- navigation (manual navigation always runs the step) ---------- */
  const goNext = useCallback(() => {
    setStep((s) => Math.min(s + 1, total - 1))
    setRunning(true)
  }, [total])
  const goBack = useCallback(() => {
    setStep((s) => Math.max(s - 1, 0))
    setRunning(true)
  }, [])
  const replay = useCallback(() => {
    setStep(0)
    setNonce((n) => n + 1)
    setRunning(true)
    setAuto(false)
  }, [])
  const switchMode = (m) => {
    setMode(m)
    setRunning(false) // leaving or entering Try it always pauses Watch
    setAuto(false)
  }
  const resetSandbox = () => {
    setShell(createShell())
    setSandboxKey((k) => k + 1)
  }

  /* ---------- the animation timeline of the current step ---------- */
  const stepCmds = useMemo(() => (current?.terminal || []).map((t) => t.cmd), [current])
  const kind = !hasSteps
    ? 'none'
    : current.badge === 'PROBLEM'
      ? 'problem'
      : stepCmds.length
        ? 'flow'
        : current.badge === 'RECAP'
          ? 'recap'
          : 'idle'
  const plan = useMemo(
    () => buildPlan(stepCmds, kind === 'problem' ? 4200 : kind === 'recap' ? 2800 : 1800),
    [stepCmds, kind]
  )
  const animId = `${step}:${nonce}`
  const idx = Math.min(anim.id === animId ? anim.idx : 0, plan.length - 1)
  const animDone = !hasSteps || plan[idx].kind === 'done'

  // the button shows Pause only while something is actually moving
  const isActive = running && (!animDone || auto)

  const togglePlay = useCallback(() => {
    if (isActive) {
      setRunning(false)
      setAuto(false)
      return
    }
    if (atEnd && animDone) {
      setStep(0)
      setNonce((n) => n + 1)
    }
    setRunning(true)
    setAuto(true)
  }, [isActive, atEnd, animDone])

  // advance the timeline, but only while running in Watch mode
  useEffect(() => {
    if (!hasSteps || mode !== 'watch' || !running) return
    if (plan[idx].kind === 'done') return
    const t = setTimeout(() => setAnim({ id: animId, idx: idx + 1 }), plan[idx].ms / speed)
    return () => clearTimeout(t)
  }, [hasSteps, mode, running, plan, idx, animId, speed])

  // auto-advance to the next step once the animation has finished
  useEffect(() => {
    if (!auto || !running || mode !== 'watch' || !animDone) return
    if (atEnd) {
      setAuto(false)
      return
    }
    const t = setTimeout(goNext, 1300 / speed)
    return () => clearTimeout(t)
  }, [auto, running, mode, animDone, atEnd, goNext, speed])

  // remember the furthest step reached
  useEffect(() => {
    if (!hasSteps) return
    setProgress((p) => ((p[lesson.id] ?? -1) >= step ? p : { ...p, [lesson.id]: step }))
  }, [step, hasSteps, lesson.id, setProgress])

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

  /* ---------- what is on screen right now ---------- */
  const sim = useMemo(() => simulate(lesson.steps, step), [lesson.steps, step])
  const view = useMemo(() => deriveView(plan, idx, stepCmds, speed), [plan, idx, stepCmds, speed])
  const recap = useMemo(() => recapChips(lesson.steps, lesson.recapLimit), [lesson.steps, lesson.recapLimit])
  // the file tree shows the filesystem after the commands that have already finished
  const treeSim = useMemo(() => simulate(lesson.steps, step, view.outputs), [lesson.steps, step, view.outputs])

  const stepLines = sim.lines.filter((l) => l.stepIndex === step)
  const visibleLines = sim.lines
    .filter((l) => l.stepIndex < step || (l.stepIndex === step && l.j < view.entered))
    .map((l) => (l.stepIndex === step && l.j >= view.outputs ? { ...l, out: [] } : l))
  const busy = view.entered > view.outputs
  const pending = stepLines[view.outputs]
  const promptCwd = pending ? pending.cwd : toDisplay(sim.cwd, sim.home)
  const promptUser = pending ? pending.user : sim.user
  const treeCwd = view.outputs === 0 ? sim.startCwd : stepLines[view.outputs - 1].cwdAfter

  const isErr = isErrorOutput(stepLines[view.j]?.out)
  const caption =
    kind === 'idle'
      ? 'This step is a concept: read the explanation on the right'
      : kind === 'recap'
        ? 'Everything this lesson used, in one place'
        : captionFor(view, isErr)

  // stats of the current step appear once its output has appeared
  const stats = useMemo(() => {
    const out = {}
    const upto = animDone ? step : step - 1
    lesson.steps.slice(0, upto + 1).forEach((s) => Object.assign(out, s.stats))
    return out
  }, [lesson.steps, step, animDone])

  // progress bar between the step circles
  const frac = hasSteps ? progressFrac(plan, idx) : 0
  const barP = total > 1 ? Math.min(1, (step + frac) / (total - 1)) : 1
  const barMs = hasSteps && plan[idx].kind !== 'done' ? plan[idx].ms / speed : 300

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
                      <div className="seg seg-sm" title="Playback speed">
                        {SPEEDS.map((s) => (
                          <button key={s} className={speedSel === s ? 'on' : ''} onClick={() => setSpeed(s)}>
                            {s}x
                          </button>
                        ))}
                      </div>
                      <button className="btn btn-sm" onClick={replay}>
                        <RotateCcw size={14} /> Replay
                      </button>
                      <button className="btn btn-sm btn-primary" onClick={togglePlay}>
                        {isActive ? <Pause size={14} /> : <Play size={14} />} {isActive ? 'Pause' : 'Play'}
                      </button>
                    </>
                  ) : (
                    <button className="btn btn-sm" onClick={resetSandbox}>
                      <RotateCcw size={14} /> Reset
                    </button>
                  )}
                </div>
              </div>

              {mode === 'watch' && (
                <div className="stage-flow">
                  {kind === 'problem' ? (
                    <ProblemScene lessonId={lesson.id} speed={speed} paused={!running} />
                  ) : (
                    <FlowStage
                      kind={kind}
                      view={view}
                      isErr={isErr}
                      caption={caption}
                      recap={recap}
                      speed={speed}
                      paused={!running}
                    />
                  )}
                </div>
              )}

              <div className="stage-body">
                <FileTree
                  root={mode === 'watch' ? treeSim.fs : shell.fs}
                  cwd={mode === 'watch' ? treeCwd : shell.cwd}
                />
                {mode === 'watch' ? (
                  <Terminal lines={visibleLines} cwd={promptCwd} user={promptUser} activeStep={step} busy={busy} />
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
              <div className="stepper-track" style={{ left: `${50 / total}%`, right: `${50 / total}%` }}>
                <div
                  className="stepper-fill"
                  style={{ width: `${barP * 100}%`, transitionDuration: `${barMs}ms` }}
                />
              </div>
              {lesson.steps.map((s, i) => (
                <button
                  key={i}
                  className={'step-dot' + (i === step ? ' active' : '') + (i < step ? ' done' : '')}
                  onClick={() => {
                    setStep(i)
                    setNonce((n) => n + 1)
                    setRunning(true)
                  }}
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

        <div className="panel notes-panel">
          <h3>NOTES</h3>
          <Notes lessonId={lesson.id} />
        </div>
      </aside>
    </>
  )
}