import { describe, expect, it } from 'vitest'
import { CANDIDATES, compatibilityNote, exportFileName, supportedFormats } from './mediaFormats'
import { patchWebmHeader, readWebmDuration } from './webmDuration'
import { wrapText } from './compositor'

describe('Video export: format selection', () => {
  it('prefers WebM VP9, then VP8 (both with Opus), and offers MP4 only when the browser can record it', () => {
    const chrome = new Set(['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,opus', 'video/mp4'])
    expect(supportedFormats(type => chrome.has(type)).map(f => f.id)).toEqual(['webm-vp9', 'webm-vp8', 'mp4'])
    // Chrome on Linux (no AAC encoder; a bare video/mp4 records VP9/Opus): offer H.264 + Opus, labelled as such.
    const linux = new Set(['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1.42E01E,opus', 'video/mp4'])
    expect(supportedFormats(type => linux.has(type)).map(f => f.label)).toEqual(['WebM (VP9 + Opus)', 'WebM (VP8 + Opus)', 'MP4 (H.264 + Opus)'])
    expect(supportedFormats(type => type === 'video/mp4').map(f => f.id)).toEqual(['mp4-default'])
    const firefox = new Set(['video/webm;codecs=vp8,opus', 'video/webm'])
    expect(supportedFormats(type => firefox.has(type)).map(f => f.id)).toEqual(['webm-vp8'])
    const safari = new Set(['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4'])
    const formats = supportedFormats(type => safari.has(type))
    expect(formats.map(f => f.mimeType)).toEqual(['video/mp4;codecs=avc1.42E01E,mp4a.40.2'])
    expect(supportedFormats(() => false)).toEqual([])
    expect(supportedFormats(() => { throw new Error('no MediaRecorder') })).toEqual([])
    expect(supportedFormats(type => type === 'video/webm').map(f => f.id)).toEqual(['webm'])
    expect(CANDIDATES[0].mimeType).toBe('video/webm;codecs=vp9,opus')
  })

  it('warns when a finished MP4 has codecs slide software often can’t play', () => {
    expect(compatibilityNote('video/mp4;codecs=avc1.42E01E,mp4a.40.2', true)).toBeNull()
    expect(compatibilityNote('video/webm;codecs=vp9,opus', true)).toBeNull()
    expect(compatibilityNote('video/mp4;codecs=avc1.42E01E,opus', true)).toMatch(/Opus, not AAC/)
    expect(compatibilityNote('video/mp4;codecs=avc1.42E01E,opus', false)).toBeNull()
    expect(compatibilityNote('video/mp4;codecs=vp9,opus', true)).toMatch(/didn’t record H.264/)
    expect(compatibilityNote('video/mp4', true)).toBeNull()
  })

  it('names files descriptively (site, load, date)', () => {
    expect(exportFileName('Gitugu Mini-Grid', 300, 'webm', new Date(2026, 11, 16))).toBe('GridSight-AI-3D-Product-Demo_Gitugu_300kW_2026-12-16.webm')
    expect(exportFileName('Kericho Small-Hydro & Tea Belt', 1500, 'mp4', new Date(2026, 0, 5))).toBe('GridSight-AI-3D-Product-Demo_Kericho_1500kW_2026-01-05.mp4')
  })
})

// A minimal live-style WebM header like MediaRecorder writes: EBML, Segment (unknown size), Info (TimecodeScale,
// MuxingApp), Tracks, then the first Cluster.
const bytes = (...parts:number[][]) => new Uint8Array(parts.flat())
const ebmlHeader = [0x1A, 0x45, 0xDF, 0xA3, 0x84, 0x42, 0x86, 0x81, 0x01]
const segmentUnknown = [0x18, 0x53, 0x80, 0x67, 0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF]
const info = [0x15, 0x49, 0xA9, 0x66, 0x8B, 0x2A, 0xD7, 0xB1, 0x83, 0x0F, 0x42, 0x40, 0x4D, 0x80, 0x81, 0x41]
const tracks = [0x16, 0x54, 0xAE, 0x6B, 0x80]
const cluster = [0x1F, 0x43, 0xB6, 0x75, 0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xE7, 0x81, 0x00]

describe('Video export: WebM duration', () => {
  it('adds Segment > Info > Duration to a MediaRecorder-style header and leaves the rest intact', () => {
    const head = bytes(ebmlHeader, segmentUnknown, info, tracks)
    expect(readWebmDuration(head)).toBeNull()
    const patched = patchWebmHeader(head, 245_678.5)!
    expect(patched).not.toBeNull()
    expect(readWebmDuration(patched)).toBeCloseTo(245_678.5)
    // Everything after Info (Tracks here) is byte-for-byte unchanged.
    expect([...patched.subarray(patched.length - tracks.length)]).toEqual(tracks)
    // Already has a duration: nothing to do.
    expect(patchWebmHeader(patched, 1000)).toBeNull()
  })

  it('refuses layouts it can’t patch safely', () => {
    expect(patchWebmHeader(bytes([0x00, 0x01, 0x02]), 1000)).toBeNull()
    // A sized Segment would need its size rewritten as well.
    const sized = [0x18, 0x53, 0x80, 0x67, 0x81 + info.length + tracks.length - 1]
    expect(patchWebmHeader(bytes(ebmlHeader, sized, info, tracks), 1000)).toBeNull()
    // A SeekHead's offsets would be invalidated by the insertion.
    const seekHead = [0x11, 0x4D, 0x9B, 0x74, 0x80]
    expect(patchWebmHeader(bytes(ebmlHeader, segmentUnknown, seekHead, info), 1000)).toBeNull()
    // Info after the first Cluster isn't expected.
    expect(patchWebmHeader(bytes(ebmlHeader, segmentUnknown, cluster), 1000)).toBeNull()
  })
})

describe('Video export: caption layout', () => {
  const measure = (text:string) => text.length * 10
  it('wraps to the width and ellipsises beyond the line limit', () => {
    expect(wrapText(measure, 'one two three four', 100)).toEqual(['one two', 'three four'])
    expect(wrapText(measure, 'one two three four', 90)).toEqual(['one two', 'three…'])
    expect(wrapText(measure, 'a b c d e f g h i j k l', 30, 2)).toEqual(['a b', 'c…'])
    expect(wrapText(measure, 'supercalifragilistic', 50)).toEqual(['supercalifragilistic'])
    expect(wrapText(measure, '', 50)).toEqual([])
  })
})
