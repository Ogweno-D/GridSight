import { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { MessagesSquare, RotateCcw, SendHorizontal, X } from 'lucide-react'
import { MODE_LABELS } from '../lib/dashboard'
import { applyDashboardAction, type DashboardController } from './actions'
import { planAction } from './commands'
import { kw, ordinal, people, settingsSummary } from './format'
import { rankOf, selectedResult } from './knowledge'
import { createLocalProvider } from './localProvider'
import type { ChatProvider, ChatReply, ChatTurn, DashboardAction, DashboardSnapshot, ReplyBlock } from './types'
import './chat.css'

interface Message { id:number; role:'user' | 'assistant'; text?:string; reply?:ChatReply; error?:boolean }
export interface ChatAssistantHandle { open():void; ask(question:string):void }
interface Props { snapshot:DashboardSnapshot; controller:DashboardController; provider?:ChatProvider }

const SMALL_SCREEN = '(max-width: 700px)'
const sameSettings = (a:unknown, b:unknown) => JSON.stringify(a) === JSON.stringify(b)
const blockText = (block:ReplyBlock):string => {
  switch (block.kind) {
    case 'heading': return [block.text, block.sub].filter(Boolean).join(' — ')
    case 'text': case 'note': return block.text
    case 'bullets': return block.items.join(' ')
    case 'checks': return block.items.map(item => `${item.label}: ${item.passes ? 'pass' : 'fail'}. ${item.detail}`).join(' ')
    case 'facts': return block.items.map(item => `${item.label}: ${item.value}.`).join(' ')
    case 'table': return `${block.caption}. ${block.rows.map(row => `${row.label}: ${row.values.join(', ')}`).join('; ')}`
  }
}
/** Plain-text transcript for providers that want conversation history. */
const toTurns = (messages:Message[]):ChatTurn[] => messages.map(message => ({ role:message.role, text: message.text ?? message.reply?.blocks.map(blockText).join(' ') ?? '' }))

/**
 * Floating, non-modal assistant. It reads a snapshot of the dashboard and changes it only through
 * the dashboard's own setters (via `controller`), so existing behaviour stays the single source of truth.
 */
const ChatAssistant = forwardRef<ChatAssistantHandle, Props>(function ChatAssistant({ snapshot, controller, provider:customProvider }, ref) {
  const provider = useMemo(() => customProvider ?? createLocalProvider(), [customProvider])
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  const snapshotRef = useRef(snapshot)
  snapshotRef.current = snapshot
  const messagesRef = useRef(messages)
  messagesRef.current = messages
  const pendingRef = useRef(false)
  const nextId = useRef(1)
  const panelRef = useRef<HTMLElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const launcherRef = useRef<HTMLButtonElement>(null)
  const logRef = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const panelId = useId(), titleId = useId(), hintId = useId()

  const append = (message:Omit<Message, 'id'>) => setMessages(list => [...list, { ...message, id: nextId.current++ }])
  const welcome = ():Message[] => provider.welcome ? [{ id: nextId.current++, role:'assistant', reply: provider.welcome(snapshotRef.current) }] : []

  function openPanel() {
    if (!open) returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setMessages(list => list.length ? list : welcome())
    setOpen(true)
  }
  function closePanel(restoreFocus = true) {
    setOpen(false)
    if (restoreFocus) requestAnimationFrame(() => (returnFocus.current?.isConnected ? returnFocus.current : launcherRef.current)?.focus())
  }
  function runActions(actions:DashboardAction[]) {
    for (const action of actions) {
      // On phones the sheet covers the page, so step aside before scrolling to a dashboard section.
      if (action.type === 'reveal' && window.matchMedia?.(SMALL_SCREEN).matches) closePanel(false)
      applyDashboardAction(action, controller)
    }
  }
  async function send(text:string) {
    const message = text.trim()
    if (!message || pendingRef.current) return
    const history = toTurns(messagesRef.current)
    append({ role:'user', text:message })
    setDraft('')
    pendingRef.current = true; setPending(true)
    try {
      const reply = await provider.respond({ message, history, snapshot: snapshotRef.current })
      if (reply.apply?.length) runActions(reply.apply)
      append({ role:'assistant', reply })
    } catch {
      append({ role:'assistant', error:true, text:'Sorry, I couldn’t answer that just now. The dashboard is unaffected; please try again.' })
    } finally {
      pendingRef.current = false; setPending(false)
    }
  }
  function pressAction(action:DashboardAction) {
    if (action.type === 'reveal') return runActions([action])
    const planned = (provider.planAction ?? planAction)(action, snapshotRef.current)
    if (planned.reply.apply?.length) runActions(planned.reply.apply)
    append({ role:'assistant', reply:planned.reply })
    // The pressed button belongs to a message that re-renders, so keep keyboard focus in the panel.
    inputRef.current?.focus({ preventScroll:true })
  }
  function askSuggestion(question:string) {
    void send(question)
    inputRef.current?.focus({ preventScroll:true })
  }

  useImperativeHandle(ref, () => ({ open: openPanel, ask: question => { openPanel(); void send(question) } }))
  useEffect(() => { if (open) inputRef.current?.focus({ preventScroll:true }) }, [open])
  useEffect(() => {
    if (!open) return
    // Non-modal: Escape closes when focus is in the panel (handled below) or has fallen back to the page body.
    const onKey = (event:globalThis.KeyboardEvent) => { if (event.key === 'Escape' && document.activeElement === document.body) closePanel() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })
  useEffect(() => {
    const log = logRef.current
    const last = log?.lastElementChild as HTMLElement | null
    if (log && last) log.scrollTop = Math.max(0, last.offsetTop - 8)
  }, [messages, pending])

  const fitInput = () => { const input = inputRef.current; if (!input) return; input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 96)}px` }
  useEffect(() => { if (!draft) fitInput() }, [draft])
  const onPanelKeyDown = (event:KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); closePanel() } }
  const onInputKeyDown = (event:KeyboardEvent<HTMLTextAreaElement>) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(draft) } }
  const onSubmit = (event:FormEvent) => { event.preventDefault(); void send(draft) }

  const selected = selectedResult(snapshot)
  const lastAssistant = [...messages].reverse().find(message => message.role === 'assistant')
  return <>
    <div className="gs-chat-spacer" aria-hidden="true"/>
    <button ref={launcherRef} type="button" className="gs-chat-launcher" hidden={open} aria-expanded={open} aria-controls={panelId} onClick={openPanel}>
      <MessagesSquare size={20} aria-hidden="true"/><span>Ask GridSight</span>
    </button>
    <section ref={panelRef} id={panelId} className="gs-chat-panel" role="dialog" aria-modal="false" aria-labelledby={titleId} hidden={!open} onKeyDown={onPanelKeyDown}>
      <div className="gs-chat-header">
        <div>
          <h2 id={titleId}>Ask GridSight</h2>
          <p>Plain-language answers from this dashboard’s data · runs offline</p>
        </div>
        <button type="button" className="gs-chat-icon" onClick={() => { setMessages(welcome()); inputRef.current?.focus() }} aria-label="Clear conversation" title="Clear conversation"><RotateCcw size={16} aria-hidden="true"/></button>
        <button type="button" className="gs-chat-icon" onClick={() => closePanel()} aria-label="Close assistant" title="Close (Esc)"><X size={18} aria-hidden="true"/></button>
      </div>
      {selected && <div className="gs-chat-context" aria-label="Dashboard context used for answers">
        <span><b>{selected.site.name}</b> · {ordinal(rankOf(snapshot, selected.site.id))} · <span className={selected.feasible ? 'gs-pass' : 'gs-fail'}>{selected.feasible ? 'passes gates' : 'fails a gate'}</span></span>
        <span>{MODE_LABELS[snapshot.settings.mode]} · {kw(snapshot.settings.targetLoadKw)} · cap {people(snapshot.settings.maxPopDensity)}</span>
      </div>}
      <div ref={logRef} className="gs-chat-log" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversation">
        {messages.map(message => <div key={message.id} className={`gs-chat-msg gs-chat-${message.role}${message.error ? ' gs-chat-error' : ''}`}>
          <span className="gs-sr-only">{message.role === 'user' ? 'You said:' : 'GridSight:'}</span>
          {message.text && <p>{message.text}</p>}
          {message.reply && <ReplyView reply={message.reply} latest={message === lastAssistant} current={snapshot} onAction={pressAction} onAsk={askSuggestion} disabled={pending}/>}
        </div>)}
        {pending && <div className="gs-chat-msg gs-chat-assistant gs-chat-typing"><p>Working it out…</p></div>}
      </div>
      <form className="gs-chat-form" onSubmit={onSubmit}>
        <label htmlFor={`${panelId}-input`} className="gs-sr-only">Ask a question about the sites or settings</label>
        <textarea id={`${panelId}-input`} ref={inputRef} rows={1} value={draft} maxLength={500} placeholder="Ask about a site, score or gate…" aria-describedby={hintId}
          onChange={event => { setDraft(event.target.value); fitInput() }} onKeyDown={onInputKeyDown}/>
        <button type="submit" className="gs-chat-send" disabled={!draft.trim() || pending} aria-label="Send question"><SendHorizontal size={18} aria-hidden="true"/></button>
        <p id={hintId} className="gs-chat-hint">Enter to send · Shift+Enter for a new line · Esc to close. Answers use only the dashboard’s data.</p>
      </form>
    </section>
  </>
})
export default ChatAssistant

function ReplyView({ reply, latest, current, onAction, onAsk, disabled }:{ reply:ChatReply; latest:boolean; current:DashboardSnapshot; onAction:(action:DashboardAction) => void; onAsk:(question:string) => void; disabled:boolean }) {
  const actions = (reply.actions ?? []).filter(action => latest || action.label !== 'Undo')
  const stale = reply.basis && !sameSettings(reply.basis, current.settings)
  return <>
    {reply.blocks.map((block, index) => <Block key={index} block={block}/>)}
    {stale && reply.basis && <p className="gs-chat-basis">Based on earlier settings: {settingsSummary(reply.basis)}.</p>}
    {actions.length > 0 && <div className="gs-chat-actions" role="group" aria-label="Actions">
      {actions.map(action => <button type="button" key={action.label} onClick={() => onAction(action.action)} disabled={disabled}>{action.label}</button>)}
    </div>}
    {latest && reply.suggestions && reply.suggestions.length > 0 && <div className="gs-chat-suggestions" role="group" aria-label="Suggested questions">
      {reply.suggestions.map(question => <button type="button" key={question} onClick={() => onAsk(question)} disabled={disabled}>{question}</button>)}
    </div>}
  </>
}

function Block({ block }:{ block:ReplyBlock }) {
  switch (block.kind) {
    case 'heading': return <div className="gs-chat-heading"><h3>{block.text}</h3>{block.sub && <p>{block.sub}</p>}</div>
    case 'text': return <p>{block.text}</p>
    case 'note': return <p className="gs-chat-note">{block.text}</p>
    case 'bullets': return <ul className="gs-chat-bullets">{block.items.map(item => <li key={item}>{item}</li>)}</ul>
    case 'checks': return <ul className="gs-chat-checks">{block.items.map(item => <li key={item.label} className={item.passes ? 'gs-pass' : 'gs-fail'}>
      <span className="gs-chat-mark" aria-hidden="true">{item.passes ? '✓' : '✕'}</span>
      <span><b>{item.label}: {item.passes ? 'Pass' : 'Fail'}</b> <span className="gs-chat-detail">{item.detail}</span></span>
    </li>)}</ul>
    case 'facts': return <dl className={`gs-chat-facts${block.items.some(item => item.value.length > 48) ? ' gs-chat-facts-wide' : ''}`}>{block.items.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
    case 'table': return <table className="gs-chat-table">
      <caption className="gs-sr-only">{block.caption}</caption>
      <thead><tr><td/>{block.columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{block.rows.map(row => <tr key={row.label}><th scope="row">{row.label}</th>{row.values.map((value, index) => <td key={index}>{value}</td>)}</tr>)}</tbody>
    </table>
  }
}
