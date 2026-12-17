// Sound controls for the walkthrough: mute, captions, and a settings panel (volume, narration, music, effects,
// replay the current scene with narration) with a visible status. Sits beside the site chip, clear of the story card.
import './audio.css'
import { useEffect, useId, useRef, useState } from 'react'
import { AudioLines, Captions, CaptionsOff, Repeat, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react'
import type { AudioPrefs } from './audioEngine'
import type { AudioStatus } from './useStoryAudio'
import { NARRATION } from './voiceover'

const STATUS_TEXT:Record<AudioStatus, string> = {
  unsupported:'Sound not supported', off:'Sound off', locked:'Select to enable sound', loading:'Loading narration…', muted:'Muted',
  speaking:'Narrating', ready:'Sound on', paused:'Paused', error:'Narration unavailable: captions continue'
}

interface Props {
  prefs:AudioPrefs; status:AudioStatus; sceneTitle:string
  onPrefs(update:Partial<AudioPrefs>):void
  /** Resumes/creates audio inside the click (browser autoplay rules). */
  onUnlock():void
  onReplayScene():void
}

export default function AudioControls({ prefs, status, sceneTitle, onPrefs, onUnlock, onReplayScene }:Props) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const root = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const unsupported = status === 'unsupported'
  useEffect(() => {
    if (!open) return
    const onDown = (event:PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    const onKey = (event:KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); toggle.current?.focus() } }
    document.addEventListener('pointerdown', onDown); document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const muted = prefs.muted || unsupported
  const onMute = () => { if (status === 'locked' || status === 'off') { onUnlock(); if (prefs.muted) onPrefs({ muted:false }); return } onUnlock(); onPrefs({ muted:!prefs.muted }) }
  const label = status === 'locked' || status === 'off' ? 'Enable sound' : muted ? 'Unmute sound' : 'Mute sound'

  return <div className="sim-audio" ref={root} data-status={status}>
    <button type="button" className="sim-audio-mute" onClick={onMute} disabled={unsupported} aria-label={label} title={label}>
      {muted ? <VolumeX size={16} aria-hidden="true"/> : <Volume2 size={16} aria-hidden="true"/>}
    </button>
    {/* Beside the button, not inside it, so the button's visible text matches its accessible name (WCAG 2.5.3); the
        live region below announces the same status. */}
    <span className="sim-audio-status" aria-hidden="true">{status === 'speaking' && <AudioLines size={13} className="sim-audio-bars"/>}{STATUS_TEXT[status]}</span>
    <button type="button" onClick={() => onPrefs({ captions:!prefs.captions })} aria-pressed={prefs.captions} aria-label="Captions" title={prefs.captions ? 'Hide captions' : 'Show captions'}>
      {prefs.captions ? <Captions size={16} aria-hidden="true"/> : <CaptionsOff size={16} aria-hidden="true"/>}
    </button>
    <button ref={toggle} type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls={panelId} aria-label="Sound settings" title="Sound settings">
      <SlidersHorizontal size={16} aria-hidden="true"/>
    </button>
    <p className="sim-sr-only" role="status" aria-live="polite">Sound: {STATUS_TEXT[status]}</p>
    {open && <div id={panelId} className="sim-audio-panel" role="group" aria-label="Sound settings">
      <label className="sim-audio-volume">Volume <b>{Math.round(prefs.volume * 100)}%</b>
        <input type="range" min={0} max={100} step={5} value={Math.round(prefs.volume * 100)} disabled={unsupported} aria-label="Volume"
          onChange={event => { onUnlock(); onPrefs({ volume:+event.target.value / 100, muted:false }) }}/>
      </label>
      {([['narration', 'Narration'], ['music', 'Background music'], ['effects', 'Sound effects'], ['captions', 'Captions']] as const).map(([key, text]) =>
        <label key={key} className="sim-audio-check"><input type="checkbox" checked={prefs[key]} disabled={unsupported && key !== 'captions'} onChange={event => { if (key !== 'captions') onUnlock(); onPrefs({ [key]:event.target.checked }) }}/>{text}</label>)}
      <button type="button" className="sim-button sim-audio-replay" onClick={() => { onUnlock(); setOpen(false); onReplayScene() }}>
        <Repeat size={14} aria-hidden="true"/> Replay “{sceneTitle}” with narration
      </button>
      <p className="sim-audio-note">Narration: synthetic voice ({NARRATION.voice}). Music and effects are original, generated in your browser. Captions follow the narration, also when muted.</p>
    </div>}
  </div>
}
