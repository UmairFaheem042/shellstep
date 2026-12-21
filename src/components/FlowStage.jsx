import { Fragment } from 'react'
import { Cpu, HardDrive, Monitor, Terminal as TerminalIcon } from 'lucide-react'
import { CMD_HINT, argHint, hintKey, optionHint } from '../engine/explain'

const OP_LABEL = { '|': 'pipe into next', '&&': 'then, if ok', ';': 'then' }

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
            {parts.segments.map((seg, si) => {
              const sv = view.segViews[si] ?? {}
              return (
                <Fragment key={si}>
                  {si > 0 && sv.opShown && (
                    <Chip
                      key={`${view.j}-op${si}`}
                      kind="op"
                      label="connector"
                      text={parts.connectors[si - 1]}
                      hint={OP_LABEL[parts.connectors[si - 1]] ?? 'connects to the next command'}
                    />
                  )}
                  {sv.cmdShown && (
                    <Chip
                      key={`${view.j}-${si}-cmd`}
                      kind="cmd"
                      label="command"
                      text={seg.command}
                      hint={CMD_HINT[hintKey(seg.command)] ?? 'a name looked up in your aliases and the PATH folders'}
                    />
                  )}
                  {seg.options.slice(0, sv.optsShown).map((o, i) => (
                    <Chip key={`${view.j}-${si}-o${i}`} kind="opt" label="option" text={o} hint={optionHint(seg.command, o)} />
                  ))}
                  {seg.args.slice(0, sv.argsShown).map((a, i) => (
                    <Chip
                      key={`${view.j}-${si}-a${i}`}
                      kind="arg"
                      label="argument"
                      text={a}
                      hint={argHint(seg.command, a, seg.roles[i], seg)}
                    />
                  ))}
                  {sv.inputShown && seg.input && (
                    <Chip key={`${view.j}-${si}-in`} kind="redir" label="redirect" text={`< ${seg.input}`} hint="read this file in as input" />
                  )}
                  {sv.redirShown && seg.redirect && (
                    <Chip
                      key={`${view.j}-${si}-r`}
                      kind="redir"
                      label="redirect"
                      text={`${seg.redirect.op} ${seg.redirect.target}`}
                      hint={seg.redirect.op === '>>' ? 'add the output to the end of the file' : 'write the output into the file'}
                    />
                  )}
                  {sv.redirShown && seg.errRedirect && (
                    <Chip
                      key={`${view.j}-${si}-er`}
                      kind="redir"
                      label="redirect"
                      text={`${seg.errRedirect.op} ${seg.errRedirect.target}`}
                      hint="send error messages into this file instead of the screen"
                    />
                  )}
                  {sv.bgShown && seg.background && (
                    <Chip key={`${view.j}-${si}-bg`} kind="redir" label="background" text="&" hint="run it in the background, prompt comes back" />
                  )}
                </Fragment>
              )
            })}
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
