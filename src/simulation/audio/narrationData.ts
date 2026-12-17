// The narration clips, bundled into the app as inline data in their own lazily loaded chunk. The walkthrough's voice
// therefore needs no network call of its own: the chunk arrives like any other part of the app, and the clips are
// decoded locally with Web Audio.
export const CLIP_DATA = import.meta.glob('./narration/*.mp3', { query:'?inline', import:'default', eager:true }) as Record<string, string>
