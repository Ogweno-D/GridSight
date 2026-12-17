// MediaRecorder writes WebM as a live stream: the Segment has an unknown size and Info has no Duration, so some players
// and slide software show no length and can't seek. This inserts a Duration element into Segment > Info. It only
// touches the header, and gives up (returning the input unchanged) on any layout it doesn't expect, e.g. a SeekHead
// whose offsets the insertion would invalidate.
const ID = { EBML:0x1A45DFA3, Segment:0x18538067, Info:0x1549A966, Duration:0x4489, TimecodeScale:0x2AD7B1, SeekHead:0x114D9B74, Cluster:0x1F43B675 }

interface Vint { value:number; length:number; unknown:boolean }
function readVint(bytes:Uint8Array, at:number, keepMarker = false):Vint | null {
  const first = bytes[at]
  if (first === undefined || first === 0) return null
  let length = 1
  while (length <= 8 && !(first & (0x80 >> (length - 1)))) length++
  if (length > 8 || at + length > bytes.length) return null
  let value = keepMarker ? first : first & (0xFF >> length)
  let allOnes = (first & (0xFF >> length)) === (0xFF >> length)
  for (let i = 1; i < length; i++) { value = value * 256 + bytes[at + i]; if (bytes[at + i] !== 0xFF) allOnes = false }
  return { value, length, unknown:!keepMarker && allOnes }
}

interface Element { id:number; start:number; dataStart:number; size:number; unknown:boolean; end:number }
function readElement(bytes:Uint8Array, at:number):Element | null {
  const id = readVint(bytes, at, true); if (!id) return null
  const size = readVint(bytes, at + id.length); if (!size) return null
  const dataStart = at + id.length + size.length
  return { id:id.value, start:at, dataStart, size:size.value, unknown:size.unknown, end:size.unknown ? Infinity : dataStart + size.value }
}

const sizeVint8 = (size:number) => { const out = new Uint8Array(8); out[0] = 0x01; let v = size; for (let i = 7; i >= 1; i--) { out[i] = v % 256; v = Math.floor(v / 256) } return out }

/** Returns the header bytes with Duration added, or null if the file doesn't need (or can't safely take) the fix. */
export function patchWebmHeader(head:Uint8Array, durationMs:number):Uint8Array | null {
  const ebml = readElement(head, 0)
  if (!ebml || ebml.id !== ID.EBML || !isFinite(ebml.end)) return null
  const segment = readElement(head, ebml.end)
  if (!segment || segment.id !== ID.Segment) return null
  let at = segment.dataStart
  while (at < head.length) {
    const child = readElement(head, at)
    if (!child || !isFinite(child.end) || child.end > head.length) return null
    if (child.id === ID.SeekHead || child.id === ID.Cluster) return null
    if (child.id === ID.Info) {
      let inner = child.dataStart
      while (inner < child.end) {
        const field = readElement(head, inner)
        if (!field || field.end > child.end) return null
        if (field.id === ID.Duration) return null
        inner = field.end
      }
      // Duration is in TimecodeScale units; MediaRecorder uses the default 1,000,000 ns (milliseconds).
      const duration = new Uint8Array(11)
      duration.set([0x44, 0x89, 0x88])
      new DataView(duration.buffer).setFloat64(3, durationMs)
      if (!segment.unknown) return null // a sized Segment would need its size rewritten too
      const infoId = head.subarray(child.start, child.start + (readVint(head, child.start, true)?.length ?? 4))
      const body = head.subarray(child.dataStart, child.end)
      const newSize = sizeVint8(body.length + duration.length)
      const out = new Uint8Array(head.length + (infoId.length + newSize.length + body.length + duration.length) - (child.end - child.start))
      let o = 0
      const put = (part:Uint8Array) => { out.set(part, o); o += part.length }
      put(head.subarray(0, child.start)); put(infoId); put(newSize); put(body); put(duration); put(head.subarray(child.end))
      return out
    }
    at = child.end
  }
  return null
}

/** Adds the duration to a recorded WebM blob (no-op for other formats or unexpected layouts). */
export async function fixWebmDuration(blob:Blob, durationMs:number):Promise<Blob> {
  if (!/webm/i.test(blob.type) || !(durationMs > 0)) return blob
  const headLength = Math.min(blob.size, 256 * 1024)
  const head = new Uint8Array(await blob.slice(0, headLength).arrayBuffer())
  // Only the elements before the first Cluster matter; stop the scan there.
  const cluster = indexOfCluster(head)
  const patched = patchWebmHeader(cluster > 0 ? head.subarray(0, cluster) : head, durationMs)
  if (!patched) return blob
  return new Blob([patched as BlobPart, blob.slice(cluster > 0 ? cluster : headLength)], { type:blob.type })
}

function indexOfCluster(bytes:Uint8Array):number {
  for (let i = 0; i + 3 < bytes.length; i++) if (bytes[i] === 0x1F && bytes[i + 1] === 0x43 && bytes[i + 2] === 0xB6 && bytes[i + 3] === 0x75) return i
  return -1
}

/** Reads Segment > Info > Duration (ms) back from a header, for tests and the export's self-check. */
export function readWebmDuration(head:Uint8Array):number | null {
  const ebml = readElement(head, 0); if (!ebml || !isFinite(ebml.end)) return null
  const segment = readElement(head, ebml.end); if (!segment || segment.id !== ID.Segment) return null
  let at = segment.dataStart
  while (at < head.length) {
    const child = readElement(head, at); if (!child || !isFinite(child.end)) return null
    if (child.id === ID.Info) {
      let inner = child.dataStart
      while (inner < child.end) {
        const field = readElement(head, inner); if (!field) return null
        if (field.id === ID.Duration) { const view = new DataView(head.buffer, head.byteOffset + field.dataStart, field.size); return field.size === 8 ? view.getFloat64(0) : view.getFloat32(0) }
        inner = field.end
      }
      return null
    }
    at = child.end
  }
  return null
}
