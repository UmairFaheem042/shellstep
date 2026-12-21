import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Pause, Play, RotateCcw } from 'lucide-react'
import { nextLesson } from '../data/course'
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
  const [open, setOpen] = useState(text.length > 0)
  if (!open) {
    return (
      <button className="btn btn-block" onClick={() => setOpen(true)}>
        + Add a note
      </button>
    )
  }
  return (
    <textarea
      className="notes"
      value={text}
      onChange={(e) => setText(e.target.value)}
      placeholder="Your notes for this lesson…"
      aria-label="Your notes for this lesson"
      autoFocus={text.length === 0}
    />
  )
}

export default function LessonView({ lesson, setProgress }) {
  const navigate = useNavigate()
  const total = lesson.steps.length
  const hasSteps = total > 0
  const [step, setStep] = useState(0)
  const [running, setRunning] = useState(true) // is the animation moving?
  const [mode, setMode] = useState('watch') // 'watch' | 'try'
  const [speedRaw, setSpeed] = useLocalStorage('shellstep:speed', 1)
  const speedSel = SPEEDS.includes(speedRaw) ? speedRaw : 1
  const speed = speedSel * SPEED_BASE
  const [nonce, setNonce] = useState(0) // bump to restart the current step's animation
  const [anim, setAnim] = useState({ id: '', idx: 0 })
  const [shell, setShell] = useState(() => createShell())
  const [sandboxKey, setSandboxKey] = useState(0)
  const [, force] = useReducer((x) => x + 1, 0)
  const railRef = useRef(null)

  const atEnd = step >= total - 1
  const next = nextLesson(lesson.id)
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
  }, [])
  const switchMode = (m) => {
    setMode(m)
    setRunning(false) // leaving or entering Try it always pauses Watch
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
  const isActive = running && !animDone

  // Play runs the current step and then stops. Moving on is always up to you (Next, the step
  // numbers or the arrow keys). Pressing Play on a finished step plays it again.
  const togglePlay = useCallback(() => {
    if (isActive) {
      setRunning(false)
      return
    }
    if (animDone) setNonce((n) => n + 1)
    setRunning(true)
  }, [isActive, animDone])

  // advance the timeline, but only while running in Watch mode
  useEffect(() => {
    if (!hasSteps || mode !== 'watch' || !running) return
    if (plan[idx].kind === 'done') return
    const t = setTimeout(() => setAnim({ id: animId, idx: idx + 1 }), plan[idx].ms / speed)
    return () => clearTimeout(t)
  }, [hasSteps, mode, running, plan, idx, animId, speed])

  // keep the current step number in view when the rail scrolls (a long lesson, or the bottom bar on a narrow screen)
  useEffect(() => {
    railRef.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [step])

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

  // Progress of the current step. Every phase of the plan fills the bar from where the last one
  // ended. A paused phase starts again from its beginning when you press Play (the timer does too).
  const barFrom = hasSteps && idx > 0 ? progressFrac(plan, idx - 1) : 0
  const barTo = hasSteps ? progressFrac(plan, idx) : 0
  const barMoving = hasSteps && running && !animDone
  const barNow = animDone ? 1 : barFrom

  const onPrimary = () => {
    if (!atEnd) goNext()
    else if (next) navigate(`/learn/${next.id}`)
  }
  const primaryLabel = !atEnd
    ? `Next: ${lesson.steps[step + 1].label}`
    : next
      ? `Next lesson: ${next.title}`
      : 'Finished'

  const cycleSpeed = () => setSpeed(SPEEDS[(SPEEDS.indexOf(speedSel) + 1) % SPEEDS.length])
  const eyebrow = `${lesson.title} · ${lesson.time} · ${lesson.level}`

  return (
    <>
      {/* ---- left: step numbers ---- */}
      <nav className="rail" aria-label="Steps" ref={railRef}>
        {lesson.steps.map((s, i) => (
          <button
            key={i}
            className={'rail-btn' + (i === step ? ' active' : '') + (i < step ? ' done' : '')}
            title={s.label}
            aria-label={`Step ${i + 1}: ${s.label}`}
            aria-current={i === step ? 'step' : undefined}
            style={{ '--n': Math.min(i, 12) }}
            onClick={() => {
              setStep(i)
              setNonce((n) => n + 1)
              setRunning(true)
            }}
          >
            {i + 1}
          </button>
        ))}
      </nav>

      {/* ---- middle: the current step in words ---- */}
      <section className="step-col">
        {/* the words grow to fill the column, so the buttons below sit at the bottom of the screen */}
        {/* keyed by the step, so the words ease in again each time the step changes */}
        <div className="step-main" key={step}>
          <div className="eyebrow">{eyebrow}</div>
          {hasSteps ? (
            <>
              <h1 className="step-title">{current.title}</h1>
              <div className="step-body">
                {current.body.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
              {current.keyIdea && (
                <div className="keyidea">
                  <div className="keyidea-label">Key idea</div>
                  <p>{current.keyIdea}</p>
                </div>
              )}
            </>
          ) : (
            <>
              <h1 className="step-title">{lesson.title}</h1>
              <div className="step-body">
                <p>{lesson.summary}</p>
              </div>
            </>
          )}
        </div>

        <div className="step-foot">
          {hasSteps && (
            <div className="step-actions">
              <button className="btn" onClick={goBack} disabled={step === 0}>
                Back
              </button>
              <button className="btn btn-primary" onClick={onPrimary} disabled={atEnd && !next}>
                <span>{primaryLabel}</span> <ArrowRight size={16} />
              </button>
            </div>
          )}
          <Notes lessonId={lesson.id} />
          {hasSteps && mode === 'watch' && <div className="shortcuts">← → step · R replay · Space play/pause</div>}
        </div>
      </section>

      {/* ---- right: terminal, what is behind it, filesystem ---- */}
      <section className="stage-col">
        {hasSteps ? (
          <>
            <div className="card term-card">
              <div className="term-head">
                <div className="term-title">
                  {mode === 'watch' ? `${promptUser}@linux: watching` : `${shell.user}@linux: your turn`}
                </div>
                <div className="term-actions">
                  <button
                    className="btn"
                    onClick={() => switchMode(mode === 'watch' ? 'try' : 'watch')}
                    title={mode === 'watch' ? 'Type commands yourself' : 'Go back to the guided steps'}
                  >
                    {mode === 'watch' ? 'Try it myself' : 'Watch again'}
                  </button>
                  {mode === 'watch' ? (
                    <>
                      <button className="btn btn-speed" onClick={cycleSpeed} title="Playback speed">
                        {speedSel}x
                      </button>
                      <button className="btn btn-primary" onClick={togglePlay}>
                        {isActive ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                        {isActive ? 'Pause' : 'Play'}
                      </button>
                    </>
                  ) : (
                    <button className="btn btn-primary" onClick={resetSandbox}>
                      <RotateCcw size={16} /> Reset
                    </button>
                  )}
                </div>
              </div>

              {mode === 'watch' && (
                <div
                  className="sim-bar"
                  role="progressbar"
                  aria-label="Progress of this step's simulation"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(barNow * 100)}
                >
                  <i
                    key={`${animId}:${idx}:${barMoving}`}
                    className={barMoving ? 'go' : undefined}
                    style={{
                      '--from': barNow,
                      '--to': barTo,
                      '--dur': `${plan[idx].ms / speed}ms`,
                    }}
                  />
                </div>
              )}

              {mode === 'watch' ? (
                <Terminal
                  lines={visibleLines}
                  cwd={promptCwd}
                  user={promptUser}
                  activeStep={step}
                  busy={busy}
                  ghost={current.ghost}
                />
              ) : (
                <TryTerminal key={sandboxKey} shell={shell} suggestions={suggestions} onRun={force} />
              )}

              <div className="term-stats">
                {mode === 'watch' ? (
                  lesson.statLabels.map((label) => (
                    <span key={label}>
                      {label.toLowerCase()}: <b>{stats[label] ?? '?'}</b>
                    </span>
                  ))
                ) : (
                  <>
                    <span>
                      dir: <b>{shell.cwd}</b>
                    </span>
                    <span>
                      commands run: <b>{shell.count}</b>
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className={'stage-bottom' + (mode === 'watch' ? '' : ' solo')}>
              {mode === 'watch' && (
                <div className="card panel-card">
                  <div className="panel-title">What&rsquo;s behind the prompt</div>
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
              <FileTree
                root={mode === 'watch' ? treeSim.fs : shell.fs}
                cwd={mode === 'watch' ? treeCwd : shell.cwd}
              />
            </div>
          </>
        ) : (
          <div className="card panel-card coming-soon">
            <h2>This lesson is coming soon</h2>
            <p>The lessons are being built one at a time. You can still jot down a note on the left.</p>
          </div>
        )}
      </section>
    </>
  )
}
