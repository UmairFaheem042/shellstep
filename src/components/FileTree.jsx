import { Archive, ChevronDown, ChevronRight, File, Folder, FolderOpen, Link2 } from 'lucide-react'
import { cmpName, getNode, linkAbs } from '../engine/fs'

// does this folder contain something created during the session?
const hasFresh = (node) =>
  node.type === 'dir' && Object.values(node.children).some((c) => c.born || hasFresh(c))

const ARCH = /\.(tar|tgz|gz|zip|bz2|xz)$/i

function Branch({ root, node, path, cwd, depth }) {
  const names = Object.keys(node.children).sort(cmpName)
  return names.map((name) => {
    const child = node.children[name]
    const childPath = path === '/' ? '/' + name : path + '/' + name
    const isDir = child.type === 'dir'
    const isLink = child.type === 'link'
    const open = isDir && (cwd === childPath || cwd.startsWith(childPath + '/') || hasFresh(child))
    const here = cwd === childPath
    const broken = isLink && !getNode(root, linkAbs(path, child))
    const Icon = isDir ? (open ? FolderOpen : Folder) : isLink ? Link2 : ARCH.test(name) ? Archive : File
    return (
      <div key={childPath}>
        <div
          className={
            'tree-row' + (here ? ' here' : '') + (name.startsWith('.') ? ' dim' : '') + (broken ? ' broken' : '')
          }
          style={{ paddingLeft: 8 + depth * 16 }}
        >
          {isDir ? open ? <ChevronDown size={12} /> : <ChevronRight size={12} /> : <span className="tree-gap" />}
          <Icon size={14} />
          <span>{name}</span>
          {isLink && <span className="tree-target">→ {child.target}</span>}
          {isDir && !open && <span className="tree-count">({Object.keys(child.children).length})</span>}
          {!isDir && (child.nlink ?? 1) > 1 && <span className="tree-count">×{child.nlink} names</span>}
          {child.born && <span className="new-tag">new</span>}
          {here && <span className="here-tag">you are here</span>}
        </div>
        {open && <Branch root={root} node={child} path={childPath} cwd={cwd} depth={depth + 1} />}
      </div>
    )
  })
}

export default function FileTree({ root, cwd }) {
  return (
    <div className="tree-card">
      <div className="tree-title">FILESYSTEM</div>
      <div className={'tree-row' + (cwd === '/' ? ' here' : '')}>
        <FolderOpen size={14} />
        <span>/</span>
        {cwd === '/' && <span className="here-tag">you are here</span>}
      </div>
      <Branch root={root} node={root} path="/" cwd={cwd} depth={1} />
    </div>
  )
}
