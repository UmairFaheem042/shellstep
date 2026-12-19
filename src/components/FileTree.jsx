import { ChevronDown, ChevronRight, File, Folder, FolderOpen } from 'lucide-react'
import { cmpName } from '../engine/fs'

function Branch({ node, path, cwd, depth }) {
  const names = Object.keys(node.children).sort(cmpName)
  return names.map((name) => {
    const child = node.children[name]
    const childPath = path === '/' ? '/' + name : path + '/' + name
    const isDir = child.type === 'dir'
    const open = isDir && (cwd === childPath || cwd.startsWith(childPath + '/'))
    const here = cwd === childPath
    return (
      <div key={childPath}>
        <div
          className={'tree-row' + (here ? ' here' : '') + (name.startsWith('.') ? ' dim' : '')}
          style={{ paddingLeft: 8 + depth * 16 }}
        >
          {isDir ? open ? <ChevronDown size={12} /> : <ChevronRight size={12} /> : <span className="tree-gap" />}
          {isDir ? open ? <FolderOpen size={14} /> : <Folder size={14} /> : <File size={14} />}
          <span>{name}</span>
          {isDir && !open && <span className="tree-count">({Object.keys(child.children).length})</span>}
          {here && <span className="here-tag">you are here</span>}
        </div>
        {open && <Branch node={child} path={childPath} cwd={cwd} depth={depth + 1} />}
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
      <Branch node={root} path="/" cwd={cwd} depth={1} />
    </div>
  )
}