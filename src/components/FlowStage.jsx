import { Cpu, HardDrive, Monitor, Terminal as TerminalIcon } from 'lucide-react'
import { CMD_HINT, argHint, optionHint } from '../engine/explain'

const NODES = [
  { id: 'terminal', Icon: Monitor, label: 'Terminal', sub: 'where you type' },
  { id: 'shell', Icon: TerminalIcon, label: 'Shell (bash)', sub: 'reads the line' },
  { id: 'kernel', Icon: Cpu, label: 'Kernel', sub: 'talks to hardware' },
  { id: 'fs', Icon: HardDrive, label: 'Filesystem', sub: 'files on disk' },
]

const colX = (i) => `${12.5 + 25 * i}%`

function Chip({ kind, label, text, hint, delay = 0 }) {
  return (
    <div className="chip-wrap pop" style={{ animationDelay: `${delay}ms` }}>
      <div className="chip-label">{label}</div>
      <div className={'cmd-chip ' + kind}>{text}</div>
      <div className="chip-hint">{hint}</div>
    </div>
  )
}

export default function FlowStage({ kind, view, isErr, caption, recap, speed, paused }) {
  const parts = view.parts
  const pk = view.packet

  return (
    <div className={'flow' + (paused ? ' paused' : '')} style={{ '--speed': speed }}>
      <div className="builder">
        {kind === 'flow' && parts && (
          <div className="chips-row">
            {view.cmdShown && (
              <Chip
                key={`${view.j}-cmd`}
                kind="cmd"
                label="command"
                text={parts.command}
                hint={CMD_HINT[parts.command] ?? 'not a known program'}
              />
            )}
            {parts.options.slice(0, view.optsShown).map((o, i) => (
              <Chip key={`${view.j}-o${i}`} kind="opt" label="option" text={o} hint={optionHint(parts.command, o)} />
            ))}
            {parts.args.slice(0, view.argsShown).map((a, i) => (
              <Chip
                key={`${view.j}-a${i}`}
                kind="arg"
                label="argument"
                text={a}
                hint={argHint(parts.command, a, parts.roles[i], parts)}
              />
            ))}
            {view.redirShown && parts.redirect && (
              <Chip
                key={`${view.j}-r`}
                kind="redir"
                label="redirect"
                text={`${parts.redirect.op} ${parts.redirect.target}`}
                hint={parts.redirect.op === '>>' ? 'add the output to the end of the file' : 'write the output into the file'}
              />
            )}
          </div>
        )}

        {kind === 'recap' && (
          <div className="chips-row">
            {recap.map((r, i) => (
              <Chip key={r.text} kind="cmd" label="learned" text={r.text} hint={r.hint} delay={(i * 90) / speed} />
            ))}
          </div>
        )}

        {kind === 'idle' && <div className="builder-hint">No command in this step.</div>}
      </div>

      <div className="lane">
        <div className="lane-line" />
        <div
          className="lane-fill"
          style={{ width: `${25 * view.maxNode}%`, transitionDuration: `${pk.ms}ms` }}
        />
        {pk.visible && (
          <div
            key={`pk-${view.j}`}
            className={'packet' + (pk.kind === 'out' ? (isErr ? ' err' : ' out') : '')}
            style={{ left: colX(pk.node), transitionDuration: `${pk.ms}ms` }}
          >
            {pk.kind === 'out' ? (isErr ? 'error' : 'result') : pk.text}
          </div>
        )}
      </div>

      <div className="nodes">
        {NODES.map(({ id, Icon, label, sub }, i) => (
          <div
            key={id}
            className={'node' + (view.activeNode === i ? ' on' : '') + (kind === 'flow' && i > view.reach ? ' idle' : '')}
          >
            <Icon size={18} />
            <b>{label}</b>
            <span>{sub}</span>
          </div>
        ))}
      </div>

      <div className="flow-caption">{caption}</div>
    </div>
  )
}
