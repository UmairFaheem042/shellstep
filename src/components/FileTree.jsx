import { useEffect, useRef } from 'react'
import { ChevronRight } from 'lucide-react'
import { cmpName, getNode, linkAbs } from '../engine/fs'

// does this folder contain something created during the session?
const hasFresh = (node) =>
  node.type === 'dir' && Object.values(node.children).some((c) => c.born || hasFresh(c))

// One column per folder on the way from / to the current directory.
// The names on the path are highlighted; the last column is what is in the current directory.
function Column({ root, dirPath, node, picked }) {
  const names = Object.keys(node.children).sort(cmpName)
  return (
    <div className="fs-col">
      {names.length === 0 && <div className="fs-empty">(empty)</div>}
      {names.map((name) => {
        const child = node.children[name]
        const isDir = child.type === 'dir'
        const isLink = child.type === 'link'
        const broken = isLink && !getNode(root, linkAbs(dirPath, child))
        const on = name === picked
        return (
          <div
            key={name}
            className={
              'fs-row' + (on ? ' on' : '') + (name.startsWith('.') ? ' dim' : '') + (broken ? ' broken' : '')
            }
          >
            <span>{name}</span>
            {isLink && <span className="fs-target">→ {child.target}</span>}
            {!isDir && (child.nlink ?? 1) > 1 && <span className="fs-meta">×{child.nlink} names</span>}
            {child.born && <span className="new-tag">new</span>}
            {!child.born && isDir && !on && hasFresh(child) && <span className="new-tag">new inside</span>}
            {isDir && <ChevronRight size={13} className="fs-arrow" />}
          </div>
        )
      })}
    </div>
  )
}

export default function FileTree({ root, cwd }) {
  const ref = useRef(null)
  const parts = cwd.split('/').filter(Boolean)

  useEffect(() => {
    if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth
  }, [cwd])

  const cols = []
  let path = ''
  for (let i = 0; i <= parts.length; i++) {
    const node = getNode(root, path || '/')
    if (!node || node.type !== 'dir') break
    cols.push(<Column key={path || '/'} root={root} dirPath={path || '/'} node={node} picked={parts[i]} />)
    path += '/' + (parts[i] ?? '')
  }

  return (
    <div className="card panel-card">
      <div className="panel-title">
        Filesystem <small>{cwd}</small>
      </div>
      <div className="fs-wrap">
        <div className="fs-cols" ref={ref}>
          {cols}
        </div>
      </div>
    </div>
  )
}
