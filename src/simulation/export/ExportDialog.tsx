// UI for "Download 3D Presentation": options, a live preview of exactly what is being recorded, progress with time
// remaining and cancel, and the finished file's details (with what the browser read back from it).
import './export.css'
import { useEffect, useId, useRef, useState } from 'react'
import { CircleStop, Download, FileText, Film, LoaderCircle, TriangleAlert, X } from 'lucide-react'
import { formatKw } from '../model'
import { SIZES, type ExportOptions, type VideoExport } from './useVideoExport'

const time = (seconds:number) => { const s = Math.max(0, Math.round(seconds)), m = Math.floor(s / 60); return m ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s` }
const megabytes = (bytes:number) => `${(bytes / 1048576).toFixed(bytes > 104857600 ? 0 : 1)} MB`

interface Props {
  video:VideoExport
  siteName:string; itLoadKw:number; passes:boolean
  /** Video length (seconds, including title and end cards) with or without narration pacing. */
  estimate(narration:boolean):number
  defaults:{ narration:boolean; music:boolean; effects:boolean; captions:boolean }
}

export function ExportButton({ video, disabled }:{ video:VideoExport; disabled:boolean }) {
  return <button type="button" className="sim-export-cta" onClick={video.open} disabled={disabled} aria-label="Download 3D Presentation"
    title={disabled ? 'Needs WebGL: the 3D view isn’t available in this browser' : 'Record the full narrated walkthrough as a video for slides'}>
    <Download size={15} aria-hidden="true"/> <span>Download 3D Presentation</span>
  </button>
}

function Preview({ canvas }:{ canvas:HTMLCanvasElement | null }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => { const box = host.current; if (!box || !canvas) return; box.appendChild(canvas); return () => { canvas.remove() } }, [canvas])
  return <div className="sim-export-screen" ref={host}>{!canvas && <span><LoaderCircle size={22} className="sim-export-spin" aria-hidden="true"/> Preparing narration and the 3D view…</span>}</div>
}

export default function ExportDialog({ video, siteName, itLoadKw, passes, estimate, defaults }:Props) {
  const titleId = useId()
  const formats = video.formats
  const [options, setOptions] = useState<ExportOptions>(() => ({ formatId:formats[0]?.id ?? 'webm', size:'1080p', ...defaults }))
  const dialog = useRef<HTMLDivElement>(null)
  const { stage } = video
  const recording = stage === 'preparing' || stage === 'recording' || stage === 'paused' || stage === 'finishing'
  useEffect(() => { if (stage !== 'closed') dialog.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll:true }) }, [stage])
  useEffect(() => {
    if (stage === 'closed' || recording) return
    const onKey = (event:KeyboardEvent) => { if (event.key === 'Escape') video.close() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [stage, recording, video])
  if (stage === 'closed') return null

  const format = formats.find(f => f.id === options.formatId) ?? formats[0]
  const set = (update:Partial<ExportOptions>) => setOptions(current => ({ ...current, ...update }))
  const seconds = estimate(options.narration)
  const unsupported = !video.capability.ok || !formats.length

  if (recording) {
    const p = video.progress
    const percent = Math.round((p?.fraction ?? 0) * 100)
    const where = !p ? 'Getting ready' : p.phase === 'title' ? 'Title card' : p.phase === 'end' ? 'End card' : `Scene ${p.sceneIndex + 1} of ${p.sceneCount}: ${p.sceneTitle}`
    return <div className="sim-export-studio" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={dialog}>
      <div className="sim-export-studio-inner">
        <div className="sim-export-head">
          <h2 id={titleId}>{stage === 'paused' ? 'Recording paused' : stage === 'finishing' ? 'Finishing the video…' : stage === 'preparing' ? 'Preparing to record…' : <><i className="sim-export-rec" aria-hidden="true"/> Recording 3D Presentation</>}</h2>
          <button type="button" className="sim-button sim-export-cancel" onClick={video.cancel} data-autofocus disabled={stage === 'finishing'}><CircleStop size={15} aria-hidden="true"/> Cancel</button>
        </div>
        <Preview canvas={video.preview}/>
        <div className="sim-export-hud">
          <div className="sim-export-bar" role="progressbar" aria-label="Recording progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${percent}%, ${where}`}><span style={{ transform:`scaleX(${(p?.fraction ?? 0)})` }}/></div>
          <p className="sim-export-where"><b>{where}</b><span>{percent}%{p ? ` · about ${time(p.remaining)} left of ${time(p.total)}` : ''}</span></p>
          <p className="sim-export-note" role="status" aria-live="polite">{stage === 'paused' ? 'This tab was hidden, so recording paused. It continues when you return.' : 'Recording runs in real time. Keep this tab open and visible; the download starts automatically at the end.'}</p>
        </div>
      </div>
    </div>
  }

  return <div className="sim-export-backdrop" onPointerDown={event => { if (event.target === event.currentTarget) video.close() }}>
    <div className="sim-export-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={dialog}>
      <div className="sim-export-head">
        <h2 id={titleId} tabIndex={-1} data-autofocus><Film size={18} aria-hidden="true"/> {stage === 'done' ? 'Your 3D presentation is ready' : 'Download 3D Presentation'}</h2>
        <button type="button" className="sim-export-close" onClick={video.close} aria-label="Close"><X size={16} aria-hidden="true"/></button>
      </div>

      {stage === 'done' && video.result && <>
        <p>The download should have started. Insert the file into your slides like any other video.</p>
        <dl className="sim-export-facts">
          <div><dt>File</dt><dd>{video.result.fileName}</dd></div>
          <div><dt>Length</dt><dd>{time(video.result.seconds)}</dd></div>
          <div><dt>Resolution</dt><dd>{video.result.probe ? `${video.result.probe.width}×${video.result.probe.height}` : `${video.result.width}×${video.result.height}`} · 16:9 · up to 30 fps</dd></div>
          <div><dt>Tracks</dt><dd>{video.result.videoTracks ? 'Video ✓' : 'No video ✗'} · {video.result.audioTracks ? 'Audio ✓' : 'No audio'}</dd></div>
          <div><dt>Format</dt><dd>{video.result.mimeType}</dd></div>
          <div><dt>Size</dt><dd>{megabytes(video.result.size)}</dd></div>
        </dl>
        {video.result.notes.map(note => <p key={note} className="sim-export-warn"><TriangleAlert size={14} aria-hidden="true"/> {note}</p>)}
        <div className="sim-export-actions">
          <button type="button" className="sim-button" onClick={video.downloadAgain}><Download size={14} aria-hidden="true"/> Download again</button>
          <button type="button" className="sim-button sim-button-quiet" onClick={() => video.captionsFile()}><FileText size={14} aria-hidden="true"/> Captions (.vtt)</button>
          <button type="button" className="sim-button sim-button-quiet" onClick={video.close}>Done</button>
        </div>
      </>}

      {stage !== 'done' && <>
        <p>Records the complete <b>See GridSight in Action</b> walkthrough, with narration, music and captions, for <b>{siteName}</b> at <b>{formatKw(itLoadKw)}</b> ({passes ? 'passes the screen' : 'fails a gate, so the story shows why nothing is built'}). It uses the same 3D scene and engine results as the interactive version.</p>
        {video.error && <p className={stage === 'error' ? 'sim-export-warn' : 'sim-export-info'} role="alert">{stage === 'error' && <TriangleAlert size={14} aria-hidden="true"/>} {video.error}</p>}
        {unsupported ? <div className="sim-export-warn" role="alert">
          <p><TriangleAlert size={14} aria-hidden="true"/> <b>Video recording isn’t available in this browser.</b> {video.capability.reason ?? 'None of WebM (VP9/VP8 + Opus) or MP4 (H.264) can be recorded here.'}</p>
          <p>Alternatives: open GridSight in a current version of Chrome, Edge or Firefox; or play the walkthrough full screen and capture it with your system’s screen recorder. The captions file below works with either.</p>
        </div> : <>
          <div className="sim-export-grid">
            <label>Format
              <select value={options.formatId} onChange={event => set({ formatId:event.target.value as ExportOptions['formatId'] })}>
                {formats.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
              <small>{format?.hint}{format?.extension === 'webm' && !formats.some(f => f.extension === 'mp4') ? ' This browser can’t record MP4; if your slide software needs MP4, convert the file or record in a browser that offers MP4.' : ''}</small>
            </label>
            <fieldset><legend>Resolution</legend>
              {(Object.keys(SIZES) as ExportOptions['size'][]).map(size => <label key={size} className="sim-export-radio"><input type="radio" name="sim-export-size" checked={options.size === size} onChange={() => set({ size })}/>{SIZES[size].width}×{SIZES[size].height}{size === '1080p' ? ' (Full HD)' : ' (lighter)'}</label>)}
            </fieldset>
            <fieldset><legend>Include</legend>
              {([['narration', 'Narration'], ['music', 'Background music'], ['effects', 'Sound effects'], ['captions', 'Burned-in captions']] as const).map(([key, text]) =>
                <label key={key} className="sim-export-radio"><input type="checkbox" checked={options[key]} onChange={event => set({ [key]:event.target.checked })}/>{text}</label>)}
            </fieldset>
          </div>
          <p className="sim-export-info">About <b>{time(seconds)}</b>, recorded in real time: keep this tab open and visible until the download starts. The video shows camera movement and animation even if your device prefers reduced motion.</p>
        </>}
        <div className="sim-export-actions">
          {!unsupported && <button type="button" className="sim-button sim-export-start" onClick={() => void video.start(options)}><i className="sim-export-rec" aria-hidden="true"/> Start recording</button>}
          <button type="button" className="sim-button sim-button-quiet" onClick={() => video.captionsFile(options.narration)}><FileText size={14} aria-hidden="true"/> Captions only (.vtt)</button>
          <button type="button" className="sim-button sim-button-quiet" onClick={video.close}>Close</button>
        </div>
      </>}
    </div>
  </div>
}
