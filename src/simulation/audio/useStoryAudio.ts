// Connects the walkthrough (StoryPlan + StoryClock) to the audio engine. The story clock stays the single source of
// time: each tick picks the beat being shown and starts its spoken line at the matching offset, so pausing, resuming,
// unmuting mid-beat and jumping between scenes all stay in sync without separate audio timing.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { SimulationModel } from '../model'
import type { StoryClock } from '../story/clock'
import { beatAt, type StoryPlan } from '../story/script'
import { Ambience } from './ambience'
import { DEFAULT_PREFS, StoryAudioEngine, audioSupported, loadNarration, type AudioPrefs } from './audioEngine'
import { VOICE_LEAD, captionAt, lineOnsets, planLineIds, spokenBeat, type LineOnset } from './voiceover'

const STORAGE_KEY = 'gridsight:audio-prefs:v1'
/** While recording, each scene plays once in order, so a line's key can be known before its scene starts. */
const recordingKey = (index:number, beatId:string, lineId:string) => `rec:${index}:${beatId}:${lineId}`
const onsetCache = new WeakMap<StoryPlan, LineOnset[]>()

function loadPrefs():AudioPrefs {
  try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'); return saved ? { ...DEFAULT_PREFS, ...saved } : DEFAULT_PREFS } catch { return DEFAULT_PREFS }
}

/** Sound preferences, remembered between visits. */
export function useAudioPrefs() {
  const [prefs, setPrefsState] = useState<AudioPrefs>(loadPrefs)
  const setPrefs = useCallback((update:Partial<AudioPrefs>) => setPrefsState(current => {
    const next = { ...current, ...update, volume:Math.min(1, Math.max(0, update.volume ?? current.volume)) }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* private mode: keep in memory */ }
    return next
  }), [])
  const supported = useMemo(audioSupported, [])
  // The voice paces the story only when it can actually be heard.
  const voiceTiming = supported && prefs.narration && !prefs.muted
  return { prefs, setPrefs, supported, voiceTiming }
}

export type AudioStatus = 'unsupported' | 'off' | 'locked' | 'loading' | 'muted' | 'speaking' | 'ready' | 'paused' | 'error'

interface Options {
  prefs:AudioPrefs
  plan:StoryPlan | null
  model:SimulationModel
  story:{ index:number; playing:boolean; restart:number } | null
  clock:StoryClock
  /** When set (video export), audio follows these instead of the page's preferences. */
  override?:Partial<AudioPrefs> | null
  /** Video export in progress: the exporter owns fades and pausing, and the voice plays even if the speakers are muted
   *  (muting only affects what you hear, not what is recorded). */
  recording?:boolean
}

export function useStoryAudio({ prefs, plan, model, story, clock, override, recording = false }:Options) {
  const engine = useRef<StoryAudioEngine | null>(null)
  const [, force] = useState(0)
  const [loading, setLoading] = useState(false)
  const effective = useMemo(() => ({ ...prefs, ...override }), [prefs, override])
  const live = useRef({ plan, model, story, prefs:effective, recording })
  live.current = { plan, model, story, prefs:effective, recording }
  const spoken = useRef({ beatKey:'', sceneKey:'' })

  /** Creates/resumes the audio context. Call from a click or key press. */
  const unlock = useCallback(() => {
    if (!audioSupported()) return
    if (!engine.current) {
      try { engine.current = new StoryAudioEngine(); engine.current.subscribe(() => force(n => n + 1)); engine.current.setPrefs(live.current.prefs) } catch { return }
    }
    void engine.current.unlock()
  }, [])

  useEffect(() => { engine.current?.setPrefs(effective) }, [effective])
  // Fetch the bundled narration chunk as soon as the 3D page opens (unless the browser asks to save data), so starting
  // the walkthrough doesn't wait for it.
  useEffect(() => { if (audioSupported() && !(navigator as Navigator & { connection?:{ saveData?:boolean } }).connection?.saveData) void loadNarration().catch(() => {}) }, [])

  // Preload every line this plan can speak (bundled files from this app, not a service).
  const lineIds = useMemo(() => plan ? planLineIds(plan, model) : [], [plan, model])
  const engineReady = Boolean(engine.current)
  useEffect(() => {
    const current = engine.current
    if (!current || !lineIds.length || !effective.narration) return
    let cancelled = false
    setLoading(true)
    void current.preload(lineIds).then(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [lineIds, effective.narration, engineReady])

  // Story playing/paused/closed.
  const storyOn = story !== null, playing = story?.playing ?? false
  useEffect(() => {
    const current = engine.current
    if (!current || recording) return
    if (!storyOn) { current.fadeTo(0, .6); const t = setTimeout(() => current.stopAll(), 650); spoken.current = { beatKey:'', sceneKey:'' }; return () => clearTimeout(t) }
    if (playing) { void current.resume(); current.fadeTo(1, 1.2) } else void current.pause()
  }, [storyOn, playing, engineReady, recording])

  // Narration switched off: stop the current line now; switched back on: the next tick resumes it mid-beat.
  useEffect(() => { if (!effective.narration || (effective.muted && !recording)) { engine.current?.hush(); spoken.current.beatKey = '' } }, [effective.narration, effective.muted, recording])

  // Follow the story clock.
  useEffect(() => clock.subscribe(() => {
    const current = engine.current, { plan, model, story, prefs, recording } = live.current
    if (!current || !plan || !story) return
    const { index, t } = clock.get()
    if (index !== story.index) return
    const scene = plan.scenes[index], beat = beatAt(scene, t)
    const sceneKey = `${story.restart}:${index}`
    if (sceneKey !== spoken.current.sceneKey) {
      const first = !spoken.current.sceneKey
      spoken.current.sceneKey = sceneKey
      // A recording moves on only at the end of a scene, whose last line has finished; a line already scheduled for
      // the new scene must keep its place.
      if (!recording) current.hush()
      current.setScene(scene.id, model.source, !first)
    }
    const line = spokenBeat(plan, model, index, beat)
    const beatKey = recording && line.lineId ? recordingKey(index, beat.id, line.lineId) : `${sceneKey}:${beat.id}:${line.lineId ?? ''}`
    if (beatKey === spoken.current.beatKey) return
    const offset = t - beat.at - VOICE_LEAD
    if (offset < 0) return
    spoken.current.beatKey = beatKey
    if (scene.id === 'analysis' && Ambience.CHECK_BEATS.has(beat.id) && offset < .5) current.cue(beat.status === 'pass' ? 'pass' : beat.status === 'fail' ? 'fail' : 'info')
    if (line.lineId && prefs.narration && (!prefs.muted || recording) && story.playing) void current.speak(line.lineId, beatKey, offset)
  }), [clock])

  /**
   * Video export: schedules the next narration line on the audio clock if it starts within `window` seconds of `at`
   * (seconds into the walkthrough; negative during the title card). Frames can be far apart on slow machines, so
   * waiting for the frame after a beat starts would clip the start of each line.
   */
  const lookahead = useCallback((at:number, window:number) => {
    const current = engine.current, { plan, model, prefs, recording } = live.current
    if (!current || !plan || !recording || !prefs.narration) return
    let onsets = onsetCache.get(plan)
    if (!onsets) { onsets = lineOnsets(plan, model); onsetCache.set(plan, onsets) }
    const next = onsets.find(onset => onset.at > at)
    if (next && next.at - at <= window) void current.speak(next.lineId, recordingKey(next.sceneIndex, next.beatId, next.lineId), 0, next.at - at)
  }, [])

  useEffect(() => () => { engine.current?.dispose(); engine.current = null }, [])

  const current = engine.current
  const status:AudioStatus = !audioSupported() ? 'unsupported'
    : !current ? 'off'
    : current.state === 'locked' ? 'locked'
    : effective.muted ? 'muted'
    : current.failed.size > 0 && effective.narration ? 'error'
    : loading && effective.narration ? 'loading'
    : story && !story.playing && !recording ? 'paused'
    : current.speaking ? 'speaking'
    : 'ready'

  return { engine, unlock, lookahead, status, speaking:current?.speaking ?? null, loading }
}

/** Subscribes to the story clock and returns the caption to show (empty between lines). */
export function useCaption(plan:StoryPlan | null, model:SimulationModel, clock:StoryClock, index:number):string {
  const time = useSyncExternalStore(clock.subscribe, clock.get)
  return plan ? captionAt(plan, model, index, time.index === index ? time.t : 0) : ''
}
