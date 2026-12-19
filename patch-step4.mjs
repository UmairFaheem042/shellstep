// Applies the few small edits Step 4 needs to files you already have.
// Run from the project root:  node patch-step4.mjs
import fs from 'node:fs'

const edits = [
  {
    file: 'src/main.jsx',
    find: "import './index.css'",
    add: "import './step4.css'",
    mode: 'after',
    done: "import './step4.css'",
  },
  {
    file: 'src/data/course.js',
    find: "import introduction from './lessons/introduction-to-linux'",
    add: "import step4 from './lessons/step4'",
    mode: 'before',
    done: "from './lessons/step4'",
  },
  {
    file: 'src/data/course.js',
    find: '    ...l,\n  })),',
    add: '    ...(step4[l.id] ?? {}),',
    mode: 'inside-after-first-line',
    done: 'step4[l.id]',
  },
  {
    file: 'src/components/LessonView.jsx',
    find: "import { buildPlan, captionFor, deriveView, progressFrac, recapChips } from '../engine/explain'",
    replace: "import { buildPlan, captionFor, deriveView, isErrorLine, progressFrac, recapChips } from '../engine/explain'",
    done: 'isErrorLine, progressFrac',
  },
  {
    file: 'src/components/LessonView.jsx',
    find: "const isErr = typeof firstOut === 'string' && /^(bash|ls|cat|tree|uname|cd):|^No manual entry/.test(firstOut)",
    replace: 'const isErr = isErrorLine(firstOut)',
    done: 'isErrorLine(firstOut)',
  },
  {
    file: 'src/components/LessonView.jsx',
    find: 'const recap = useMemo(() => recapChips(lesson.steps), [lesson.steps])',
    replace:
      'const recap = useMemo(() => recapChips(lesson.steps), [lesson.steps])\n  // the file tree shows the filesystem after the commands that have already finished\n  const treeSim = useMemo(() => simulate(lesson.steps, step, view.outputs), [lesson.steps, step, view.outputs])',
    done: 'const treeSim',
  },
  {
    file: 'src/components/LessonView.jsx',
    find: "root={mode === 'watch' ? sim.fs : shell.fs}",
    replace: "root={mode === 'watch' ? treeSim.fs : shell.fs}",
    done: 'treeSim.fs',
  },
]

let problems = 0
const cache = {}
for (const e of edits) {
  if (!fs.existsSync(e.file)) {
    console.log(`MISSING   ${e.file}`)
    problems++
    continue
  }
  const raw = cache[e.file]?.raw ?? fs.readFileSync(e.file, 'utf8')
  const crlf = cache[e.file]?.crlf ?? raw.includes('\r\n')
  let text = cache[e.file]?.text ?? raw.replace(/\r\n/g, '\n')
  const label = `${e.file}  [${e.done}]`
  if (text.includes(e.done)) {
    console.log(`already   ${label}`)
    cache[e.file] = { raw, crlf, text }
    continue
  }
  if (!text.includes(e.find)) {
    console.log(`NOT FOUND ${label}\n          look for: ${e.find.split('\n')[0]}`)
    problems++
    cache[e.file] = { raw, crlf, text }
    continue
  }
  if (e.replace !== undefined) text = text.replace(e.find, () => e.replace)
  else if (e.mode === 'after') text = text.replace(e.find, () => e.find + '\n' + e.add)
  else if (e.mode === 'before') text = text.replace(e.find, () => e.add + '\n' + e.find)
  else if (e.mode === 'inside-after-first-line') {
    const first = e.find.split('\n')[0]
    text = text.replace(e.find, () => first + '\n' + e.add + '\n' + e.find.split('\n').slice(1).join('\n'))
  }
  console.log(`patched   ${label}`)
  cache[e.file] = { raw, crlf, text }
}
for (const [file, c] of Object.entries(cache)) {
  const out = c.crlf ? c.text.replace(/\n/g, '\r\n') : c.text
  if (out !== c.raw) fs.writeFileSync(file, out)
}
console.log(problems ? `\n${problems} problem(s). Tell me which line said MISSING / NOT FOUND.` : '\nAll patches applied.')
