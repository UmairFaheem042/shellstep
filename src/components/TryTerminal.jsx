import { useEffect, useRef, useState } from 'react'
import { toDisplay } from '../engine/fs'
import { Out, Prompt } from './TermParts'

export default function TryTerminal({ shell, suggestions, onRun }) {
  const [entries, setEntries] = useState([])
  const [input, setInput] = useState('')
  const [history, setHistory] = useState([])
  const [hIdx, setHIdx] = useState(-1)
  const bodyRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight
  }, [entries])

  const run = (cmd) => {
    const cwdLabel = toDisplay(shell.cwd, shell.home)
    const userLabel = shell.user
    const res = shell.exec(cmd)
    if (res.clear) setEntries([])
    else setEntries((e) => [...e, { cwd: cwdLabel, user: userLabel, cmd, out: res.out }])
    if (cmd.trim()) setHistory((h) => [...h, cmd])
    setHIdx(-1)
    setInput('')
    onRun()
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter') {
      run(input)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (!history.length) return
      const i = hIdx === -1 ? history.length - 1 : Math.max(0, hIdx - 1)
      setHIdx(i)
      setInput(history[i])
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (hIdx === -1) return
      const i = hIdx + 1
      if (i >= history.length) {
        setHIdx(-1)
        setInput('')
      } else {
        setHIdx(i)
        setInput(history[i])
      }
    } else if (e.key === 'Tab') {
      e.preventDefault()
      const r = shell.complete(input)
      if (r.line !== input) setInput(r.line)
      else if (r.options.length > 1) {
        setEntries((es) => [...es, { cwd: toDisplay(shell.cwd, shell.home), user: shell.user, cmd: input, out: [r.options.join('  ')] }])
      }
    } else if (e.ctrlKey && e.key.toLowerCase() === 'l') {
      e.preventDefault()
      setEntries([])
    }
  }

  return (
    <div className="terminal" onClick={() => inputRef.current?.focus()}>
      <div className="terminal-bar">
        <span className="dot r" />
        <span className="dot y" />
        <span className="dot g" />
        <span className="terminal-title">{shell.user}@linux: your turn</span>
      </div>

      <div className="chips">
        {suggestions.map((s) => (
          <button
            key={s}
            className="chip"
            onClick={(e) => {
              e.stopPropagation()
              run(s)
              inputRef.current?.focus()
            }}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="terminal-body" ref={bodyRef}>
        {entries.map((en, i) => (
          <div key={i} className="term-block">
            <div>
              <Prompt cwd={en.cwd} user={en.user} /> <span className="cmd">{en.cmd}</span>
            </div>
            {en.out.map((o, j) => (
              <Out key={j} line={o} />
            ))}
          </div>
        ))}
        <div className="input-line">
          <Prompt cwd={toDisplay(shell.cwd, shell.home)} user={shell.user} />
          <input
            ref={inputRef}
            className="term-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-label="Terminal input"
          />
        </div>
      </div>
    </div>
  )
}