// Picks a MediaRecorder format the current browser can actually record (never assumes MP4 support), and labels it with
// the codecs it really produces.
export interface VideoFormat { id:'webm-vp9' | 'webm-vp8' | 'webm' | 'mp4' | 'mp4-opus' | 'mp4-default'; label:string; mimeType:string; extension:'webm' | 'mp4'; hint:string }

const AAC_HINT = 'Most compatible with PowerPoint and Keynote.'
const OPUS_HINT = 'H.264 video with Opus sound (this browser can’t record AAC). Some slide software and older players can’t play Opus sound; if yours can’t, convert the audio to AAC or use WebM.'
/**
 * In order of preference: WebM VP9/Opus, then VP8/Opus, then MP4 where the browser can record it: H.264/AAC, else
 * H.264/Opus (e.g. Chrome on Linux, which has no AAC encoder), else the browser's default MP4 codecs. A bare
 * "video/mp4" is not trusted to mean H.264/AAC: Chrome records VP9/Opus in it.
 */
export const CANDIDATES:VideoFormat[] = [
  { id:'webm-vp9', label:'WebM (VP9 + Opus)', mimeType:'video/webm;codecs=vp9,opus', extension:'webm', hint:'Sharpest for its size. Plays in Chrome, Edge, Firefox and VLC.' },
  { id:'webm-vp8', label:'WebM (VP8 + Opus)', mimeType:'video/webm;codecs=vp8,opus', extension:'webm', hint:'Widely supported WebM.' },
  { id:'webm', label:'WebM', mimeType:'video/webm', extension:'webm', hint:'The browser’s default WebM codecs.' },
  { id:'mp4', label:'MP4 (H.264 + AAC)', mimeType:'video/mp4;codecs=avc1.640028,mp4a.40.2', extension:'mp4', hint:AAC_HINT },
  { id:'mp4', label:'MP4 (H.264 + AAC)', mimeType:'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension:'mp4', hint:AAC_HINT },
  { id:'mp4', label:'MP4 (H.264 + AAC)', mimeType:'video/mp4;codecs=avc1,mp4a.40.2', extension:'mp4', hint:AAC_HINT },
  { id:'mp4-opus', label:'MP4 (H.264 + Opus)', mimeType:'video/mp4;codecs=avc1.640028,opus', extension:'mp4', hint:OPUS_HINT },
  { id:'mp4-opus', label:'MP4 (H.264 + Opus)', mimeType:'video/mp4;codecs=avc1.42E01E,opus', extension:'mp4', hint:OPUS_HINT },
  { id:'mp4-default', label:'MP4 (browser’s default codecs)', mimeType:'video/mp4', extension:'mp4', hint:'The browser chooses the codecs; the finished video reports which it used.' }
]

/** Video-only variants, used if the audio track can't be captured (the export then says so). */
const VIDEO_ONLY:Record<VideoFormat['id'], string> = { 'webm-vp9':'video/webm;codecs=vp9', 'webm-vp8':'video/webm;codecs=vp8', webm:'video/webm', mp4:'video/mp4;codecs=avc1.42E01E', 'mp4-opus':'video/mp4;codecs=avc1.42E01E', 'mp4-default':'video/mp4' }

export function supportedFormats(isTypeSupported:(type:string) => boolean = type => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)):VideoFormat[] {
  const seen = new Set<string>()
  return CANDIDATES.filter(format => {
    if (seen.has(format.id)) return false
    let ok = false
    try { ok = isTypeSupported(format.mimeType) } catch { ok = false }
    if (ok) seen.add(format.id)
    return ok
  })
    // Generic WebM only if neither explicit WebM is recordable; at most one MP4 (AAC, else Opus, else browser default).
    .filter((format, _, all) => format.id !== 'webm' || !all.some(other => other.id === 'webm-vp9' || other.id === 'webm-vp8'))
    .filter((format, _, all) => format.extension !== 'mp4' || all.find(other => other.extension === 'mp4') === format)
}

/**
 * A warning for the finished file when the browser used codecs that slide software often can't play in MP4 (anything
 * but H.264 video with AAC sound). `mimeType` is what the recorder reports, e.g. "video/mp4;codecs=vp9,opus".
 */
export function compatibilityNote(mimeType:string, hasAudio:boolean):string | null {
  const type = mimeType.toLowerCase()
  if (!type.startsWith('video/mp4')) return null
  const codecs = /codecs=([^;]+)/.exec(type)?.[1].replace(/"/g, '') ?? ''
  if (!codecs) return null
  const video = /avc1|avc3|h264/.test(codecs), aac = /mp4a/.test(codecs)
  if (!video) return 'This browser didn’t record H.264 video in the MP4, so some slide software may not play it. If yours can’t, use the WebM file with a media player, or convert it to H.264/AAC MP4.'
  if (hasAudio && !aac) return 'The MP4’s sound is Opus, not AAC (this browser can’t record AAC). If your slide software plays it silently, convert the audio to AAC.'
  return null
}

export const videoOnlyMime = (format:VideoFormat) => VIDEO_ONLY[format.id]

export interface Capability { ok:boolean; reason?:string }
/** Whether this browser can record the scene at all, and if not, why (shown to the user). */
export function recordingCapability(win:Partial<Window & typeof globalThis> = typeof window === 'undefined' ? {} : window):Capability {
  if (typeof win.MediaRecorder !== 'function') return { ok:false, reason:'This browser can’t record video (no MediaRecorder support).' }
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null
  if (!canvas || typeof (canvas as HTMLCanvasElement & { captureStream?:unknown }).captureStream !== 'function') return { ok:false, reason:'This browser can’t capture the 3D canvas as video (no canvas.captureStream support).' }
  return { ok:true }
}

/** e.g. GridSight-AI-3D-Product-Demo_Gitugu_300kW_2026-12-16.webm */
export function exportFileName(siteName:string, itLoadKw:number, extension:string, date = new Date()):string {
  const site = siteName.split(' ')[0].normalize('NFKD').replace(/[^A-Za-z0-9-]/g, '') || 'Site'
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  return `GridSight-AI-3D-Product-Demo_${site}_${itLoadKw}kW_${day}.${extension}`
}
