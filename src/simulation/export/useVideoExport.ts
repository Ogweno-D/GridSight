// "Download 3D Presentation": records the existing walkthrough (the same scene, story and audio, not a copy) as a video.
//
// The scene renders at a fixed 16:9 size; after each rendered frame it calls back here, and the compositor draws that
// frame (plus labels, captions and the title/end cards) onto a 1920×1080 canvas. canvas.captureStream() supplies the
// video track and the audio engine's MediaStream destination the sound; MediaRecorder encodes both. The story keeps
// running on real time, which is what MediaRecorder timestamps against, so narration and pictures stay in step.
import { useCallback, useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react'
import type { SceneHandle } from '../EnergyInfrastructureScene'
import type { SimulationModel } from '../model'
import type { StoryClock } from '../story/clock'
import type { StoryPlan } from '../story/script'
import type { StoryAudioEngine } from '../audio/audioEngine'
import { planLineIds, storyTimeline, walkthroughVtt } from '../audio/voiceover'
import { BAND, Compositor, type Phase } from './compositor'
import { compatibilityNote, exportFileName, recordingCapability, supportedFormats, videoOnlyMime, type VideoFormat } from './mediaFormats'
import { fixWebmDuration, readWebmDuration } from './webmDuration'

export const TITLE_SECONDS = 4
export const END_SECONDS = 5
/** CSS size of the scene while recording; the renderer's pixel ratio scales it to the output size. */
export const STAGE = { width:896, height:504 }
export const SIZES = { '1080p':{ width:1920, height:1080, bitrate:6_000_000 }, '720p':{ width:1280, height:720, bitrate:3_500_000 } } as const

export interface ExportOptions { formatId:VideoFormat['id']; size:keyof typeof SIZES; narration:boolean; music:boolean; effects:boolean; captions:boolean }
export type ExportStage = 'closed' | 'setup' | 'preparing' | 'recording' | 'paused' | 'finishing' | 'done' | 'error'
export interface ExportProgress { phase:Phase; sceneIndex:number; sceneCount:number; sceneTitle:string; fraction:number; remaining:number; total:number }
export interface ExportResult {
  fileName:string; size:number; mimeType:string; seconds:number; width:number; height:number
  videoTracks:number; audioTracks:number; durationWritten:boolean
  /** What the browser reads back from the finished file (null if it couldn't be probed). */
  probe:{ width:number; height:number; duration:number } | null
  notes:string[]
}

/** Everything the exporter needs from the page, refreshed every render. */
export interface ExportLive {
  scene:RefObject<SceneHandle>
  engine:MutableRefObject<StoryAudioEngine | null>
  unlockAudio():void
  /** Schedules the next narration line if it starts within `window` seconds of `at` (seconds into the walkthrough). */
  audioLookahead(at:number, window:number):void
  plan:StoryPlan | null
  model:SimulationModel
  /** The walkthrough exactly as it would be recorded now (current site and load, at 12:00, paced to the voice when
   *  narration is included), whether or not the walkthrough is open on the page. */
  planFor(narration:boolean):{ plan:StoryPlan; model:SimulationModel }
  clock:StoryClock
  story:{ index:number; playing:boolean } | null
  /** Opens the walkthrough at scene 1, paused (the title card plays over it). */
  startStory():void
  setStoryPlaying(playing:boolean):void
  night:boolean
}

const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
const wait = (ms:number) => new Promise<void>(resolve => setTimeout(resolve, ms))

function download(blob:Blob, fileName:string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = fileName; a.rel = 'noopener'; a.style.display = 'none'
  document.body.appendChild(a); a.click(); a.remove()
  // The browser has taken the file by now; release the temporary URL.
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

function probe(blob:Blob):Promise<ExportResult['probe']> {
  return new Promise(resolve => {
    const video = document.createElement('video'), url = URL.createObjectURL(blob)
    const done = (value:ExportResult['probe']) => { clearTimeout(timer); video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); resolve(value) }
    const timer = setTimeout(() => done(null), 8000)
    video.preload = 'metadata'; video.muted = true
    video.onloadedmetadata = () => done({ width:video.videoWidth, height:video.videoHeight, duration:video.duration })
    video.onerror = () => done(null)
    video.src = url
  })
}

export function useVideoExport(live:MutableRefObject<ExportLive>) {
  const [stage, setStage] = useState<ExportStage>('closed')
  const [active, setActive] = useState<ExportOptions | null>(null)
  const [progress, setProgress] = useState<ExportProgress | null>(null)
  const [result, setResult] = useState<ExportResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<HTMLCanvasElement | null>(null)
  const formats = useRef<VideoFormat[] | null>(null)
  if (formats.current === null && typeof window !== 'undefined') formats.current = supportedFormats()
  const capability = useRef(recordingCapability()).current
  const lastBlob = useRef<{ blob:Blob; name:string } | null>(null)
  const lastNarration = useRef(true)
  const run = useRef<{ end(reason:'done' | 'cancelled' | 'failed', message?:string):void } | null>(null)

  const open = useCallback(() => { setError(null); setStage(current => current === 'closed' || current === 'done' || current === 'error' ? 'setup' : current) }, [])
  const close = useCallback(() => { if (run.current) return; lastBlob.current = null; setResult(null); setStage('closed') }, [])

  /** Captions for the video (timed from its start, after the title card). Defaults to the last recording's pacing. */
  const captionsFile = useCallback((narration = lastNarration.current) => {
    const { plan, model } = live.current.planFor(narration)
    const vtt = walkthroughVtt(plan, model, TITLE_SECONDS)
    download(new Blob([vtt], { type:'text/vtt' }), exportFileName(model.site.name, model.itLoadKw, 'vtt'))
  }, [live])

  const downloadAgain = useCallback(() => { if (lastBlob.current) download(lastBlob.current.blob, lastBlob.current.name) }, [])

  const cancel = useCallback(() => { run.current?.end('cancelled') }, [])

  const start = useCallback(async (options:ExportOptions) => {
    if (run.current) return
    const format = formats.current?.find(f => f.id === options.formatId)
    if (!capability.ok || !format) { setError(capability.reason ?? 'This browser can’t record the selected format.'); setStage('error'); return }
    // Inside the click: browsers only let audio start from a user gesture.
    live.current.unlockAudio()
    lastNarration.current = options.narration
    const size = SIZES[options.size]
    const notes:string[] = []
    let recorder:MediaRecorder | null = null, stream:MediaStream | null = null, watchdog:ReturnType<typeof setInterval> | null = null
    let phase:Phase = 'title', phaseT = 0, endAt = 0, lastFrame = performance.now(), lastReport = 0, frameGap = 1 / 30
    let finished = false
    // The recording's clock: seconds of video so far (time with the tab hidden doesn't count, as the recorder pauses
    // too). Title card, walkthrough, end card and narration all follow it, so they stay together at any frame rate.
    let recordStart = 0, pausedFor = 0, hiddenAt = 0
    const videoTime = () => { const now = performance.now(); return recordStart ? (now - recordStart - pausedFor - (hiddenAt ? now - hiddenAt : 0)) / 1000 : 0 }
    const onVisibility = () => {
      if (!recorder || recorder.state === 'inactive') return
      if (document.hidden) {
        if (!hiddenAt) hiddenAt = performance.now()
        try { recorder.pause() } catch { /* ignore */ } live.current.setStoryPlaying(false); void live.current.engine.current?.pause(); setStage('paused')
      } else {
        if (hiddenAt) { pausedFor += performance.now() - hiddenAt; hiddenAt = 0 }
        try { recorder.resume() } catch { /* ignore */ } void live.current.engine.current?.resume(); if (phase === 'story') live.current.setStoryPlaying(true); lastFrame = performance.now(); setStage('recording')
      }
    }
    /** Single exit: releases the scene, streams and listeners once; `failed`/`cancelled` discard the recording. */
    const end = (reason:'done' | 'cancelled' | 'failed', message?:string) => {
      if (finished) return
      finished = true
      if (watchdog) clearInterval(watchdog)
      document.removeEventListener('visibilitychange', onVisibility)
      if (reason !== 'done') { try { if (recorder && recorder.state !== 'inactive') recorder.stop() } catch { /* ignore */ } }
      live.current.scene.current?.setRecording(null)
      stream?.getTracks().forEach(track => track.stop())
      const engine = live.current.engine.current
      if (engine) { engine.releaseCapture(); engine.fadeTo(1, .3) }
      live.current.setStoryPlaying(false)
      run.current = null
      setActive(null); setPreview(null)
      if (reason === 'cancelled') { setStage('setup'); setError('Recording cancelled. Nothing was saved.') }
      if (reason === 'failed') { setStage('error'); setError(message ?? 'The recording failed.') }
    }
    run.current = { end }
    setResult(null); setError(null); setActive(options); setStage('preparing'); setProgress(null)
    live.current.startStory()

    try {
      // Wait for the walkthrough plan (React renders it after startStory) and the 16:9 recording layout.
      for (let i = 0; i < 120 && !(live.current.plan && live.current.story); i++) await nextFrame()
      const plan0 = live.current.plan
      if (finished) return
      if (!plan0) throw new Error('The walkthrough didn’t start.')
      const engine = live.current.engine.current
      if (!engine && (options.narration || options.music || options.effects)) notes.push('Sound isn’t available in this browser, so the video is silent.')
      if (engine && options.narration) {
        await engine.preload(planLineIds(plan0, live.current.model))
        if (engine.failed.size) notes.push('Some narration clips couldn’t be loaded; captions still show every line.')
      }
      if (finished) return
      const scene = live.current.scene.current
      if (!scene) throw new Error('The 3D view isn’t available (WebGL).')
      const compositor = new Compositor(size.width, size.height)
      let stopRecording = () => {}
      const recordedOn = new Date().toLocaleDateString('en-GB', { day:'numeric', month:'long', year:'numeric' })
      const draw = () => {
        if (finished) return
        const now = performance.now(), video = videoTime()
        frameGap += (Math.min(3, (now - lastFrame) / 1000) - frameGap) * .2
        lastFrame = now
        const { plan, model, clock } = live.current
        if (!plan) return
        const { index, t } = clock.get()
        const last = plan.scenes.length - 1
        if (phase === 'title') { phaseT = video; if (phaseT >= TITLE_SECONDS) { phase = 'story'; phaseT = 0; live.current.setStoryPlaying(true) } }
        else if (phase === 'story') { if (index === last && t >= plan.scenes[last].duration - .03) { phase = 'end'; endAt = video; phaseT = 0; engine?.fadeTo(0, END_SECONDS - .8) } }
        else { phaseT = video - endAt; if (phaseT >= END_SECONDS) stopRecording() }
        // Narration is scheduled ahead on the audio clock, so a line starts on its beat even if the next frame is late.
        if (phase !== 'end' && options.narration) live.current.audioLookahead(video - TITLE_SECONDS, Math.min(4, Math.max(.25, frameGap * 2.5)))
        const { starts, total } = storyTimeline(plan)
        const all = TITLE_SECONDS + total + END_SECONDS
        const elapsed = Math.min(all, phase === 'title' ? phaseT : phase === 'story' ? TITLE_SECONDS + starts[index] + t : TITLE_SECONDS + total + phaseT)
        compositor.draw(scene.surface(), { phase, phaseT, plan, model, index:phase === 'title' ? 0 : index, t, captions:options.captions, progress:elapsed / all,
          titleSeconds:TITLE_SECONDS, endSeconds:END_SECONDS, recordedOn, night:live.current.night })
        if (now - lastReport > 250) {
          lastReport = now
          const sceneIndex = phase === 'title' ? 0 : index
          setProgress({ phase, sceneIndex, sceneCount:plan.scenes.length, sceneTitle:plan.scenes[sceneIndex].title, fraction:elapsed / all, remaining:Math.max(0, all - elapsed), total:all })
        }
      }

      // Fixed 16:9 render size, no quality drops, story time follows the wall clock, shots framed above the caption band.
      const storyTime = (index:number) => {
        const plan = live.current.plan
        return phase === 'story' && plan ? videoTime() - TITLE_SECONDS - storyTimeline(plan).starts[index] : 0
      }
      scene.setRecording({ width:size.width, inset:BAND, onFrame:draw, storyTime })
      await nextFrame(); await nextFrame()
      if (finished) return

      const video = compositor.canvas.captureStream(30)
      const audioTracks = engine?.captureStream()?.getAudioTracks() ?? []
      stream = new MediaStream([...video.getVideoTracks(), ...audioTracks])
      try {
        recorder = new MediaRecorder(stream, { mimeType:format.mimeType, videoBitsPerSecond:size.bitrate, audioBitsPerSecond:160_000 })
      } catch {
        // Some browsers can record the picture but not this audio combination: fall back to video only and say so.
        stream = new MediaStream(video.getVideoTracks())
        recorder = new MediaRecorder(stream, { mimeType:videoOnlyMime(format), videoBitsPerSecond:size.bitrate })
        notes.push('This browser couldn’t record sound with the selected format, so the video is silent. The captions file has every line.')
      }
      const active = recorder
      const tracks = { video:stream.getVideoTracks().length, audio:stream.getAudioTracks().length }
      const chunks:Blob[] = []
      active.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      const stopped = new Promise<void>(resolve => { active.onstop = () => resolve() })
      active.onerror = () => end('failed', 'The browser stopped the recording unexpectedly.')
      stopRecording = () => { if (active.state !== 'inactive') { setStage('finishing'); active.stop() } }
      document.addEventListener('visibilitychange', onVisibility)

      // Audio: title music fades in while the opening shot settles.
      if (engine) { engine.setScene('title', live.current.model.source, false); engine.fadeTo(1, 1.5) }
      setPreview(compositor.canvas)
      phase = 'title'; phaseT = 0; lastFrame = performance.now()
      active.start(1000)
      recordStart = performance.now()
      setStage('recording')
      // If frames stop arriving (e.g. the graphics context was lost) don't record a frozen picture forever.
      watchdog = setInterval(() => {
        if (!document.hidden && active.state === 'recording' && performance.now() - lastFrame > 6000)
          end('failed', 'The 3D view stopped drawing (the graphics context may have been lost), so the recording was stopped.')
      }, 1000)

      await stopped
      if (finished) return
      const seconds = videoTime()
      const raw = new Blob(chunks, { type:active.mimeType || format.mimeType })
      if (!raw.size) throw new Error('The recording came out empty.')
      const blob = await fixWebmDuration(raw, seconds * 1000)
      const durationWritten = format.extension !== 'webm' || readWebmDuration(new Uint8Array(await blob.slice(0, 4096).arrayBuffer())) !== null
      const codecNote = compatibilityNote(active.mimeType || format.mimeType, tracks.audio > 0)
      if (codecNote) notes.push(codecNote)
      const name = exportFileName(live.current.model.site.name, live.current.model.itLoadKw, format.extension)
      lastBlob.current = { blob, name }
      download(blob, name)
      const expected = storyTimeline(live.current.plan ?? plan0).total + TITLE_SECONDS + END_SECONDS
      if (expected - seconds > 3) notes.push('The recording is shorter than the walkthrough; part of it may be missing.')
      const probed = await probe(blob)
      if (probed && (probed.width !== size.width || probed.height !== size.height)) notes.push(`The browser encoded ${probed.width}×${probed.height} instead of ${size.width}×${size.height}.`)
      end('done')
      setResult({ fileName:name, size:blob.size, mimeType:blob.type, seconds, width:size.width, height:size.height, videoTracks:tracks.video, audioTracks:tracks.audio, durationWritten, probe:probed, notes })
      setStage('done')
    } catch (problem) {
      end('failed', problem instanceof Error ? problem.message : 'The recording failed.')
    }
  }, [capability, live])

  // Leaving the page mid-recording: stop and release everything.
  useEffect(() => () => { run.current?.end('cancelled') }, [])

  return { stage, active, progress, result, error, preview, formats:formats.current ?? [], capability, open, close, start, cancel, captionsFile, downloadAgain }
}
export type VideoExport = ReturnType<typeof useVideoExport>
