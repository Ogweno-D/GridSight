// Full-length check of "Download 3D Presentation". It records the whole walkthrough in Chrome exactly as a user would,
// then inspects the downloaded file with ffprobe/ffmpeg: tracks and codecs, resolution, frame rate, duration, loudness
// balance, and audio/video synchronisation against the walkthrough's own timeline.
//
// Run: npm run test:export (builds first). Recording is real time, so each run takes the length of the video plus a
// little (~4–5 minutes). EXPORT_RUNS picks runs (default "full,voice"; add "mp4" for an MP4 run where Chrome supports it).
// Requires ffmpeg/ffprobe on PATH.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const OUT = process.env.EXPORT_DIR ?? join(process.env.TMPDIR ?? '/tmp', 'gridsight-export-check')
mkdirSync(OUT, { recursive:true })
const RUNS = (process.env.EXPORT_RUNS ?? 'full,voice').split(',').map(s => s.trim()).filter(Boolean)
const timeline = JSON.parse(execFileSync('npx', ['vite-node', 'e2e/export-timeline.ts', '--', 'gitugu', '300'], { encoding:'utf8' }).trim().split('\n').pop())

const server = await preview({ logLevel:'silent', preview:{ host:'127.0.0.1', port:4318, strictPort:false } })
const url = server.resolvedUrls.local[0], origin = new URL(url).origin
async function launch() {
  if (process.env.CHROME_PATH) return chromium.launch({ executablePath:process.env.CHROME_PATH })
  for (const options of [{ channel:'chrome' }, {}]) { try { return await chromium.launch(options) } catch { /* next */ } }
  throw new Error('No Chromium found')
}
const browser = await launch()
const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`) }
const run = (cmd, args) => execFileSync(cmd, args, { encoding:'utf8', maxBuffer:256 * 1024 * 1024, stdio:['ignore', 'pipe', 'pipe'] })
/** ffmpeg writes its analysis (silencedetect, ebur128) to stderr. */
const ffmpegLog = args => spawnSync('ffmpeg', args, { encoding:'utf8', maxBuffer:256 * 1024 * 1024 }).stderr

async function record({ name, formatLabel, size, narration = true, music = true, effects = true, captions = true }) {
  const page = await browser.newPage({ viewport:{ width:1440, height:900 }, acceptDownloads:true })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route(request => !request.href.startsWith(origin), route => route.abort())
  await page.goto(url, { waitUntil:'networkidle' })
  await page.click('header a.sim-link'); await page.waitForSelector('canvas.sim-canvas', { timeout:20000 }); await page.waitForTimeout(1500)
  await page.click('header button.sim-export-cta'); await page.waitForSelector('.sim-export-dialog')
  const options = await page.$$eval('.sim-export-dialog select option', els => els.map(o => ({ value:o.value, text:o.textContent })))
  const format = options.find(o => formatLabel instanceof RegExp ? formatLabel.test(o.text) : o.text === formatLabel)
  if (!format) { check(`${name}: format "${formatLabel}" is offered`, false, options.map(o => o.text).join(', ')); await page.close(); return null }
  await page.selectOption('.sim-export-dialog select', format.value)
  await page.check(`.sim-export-dialog input[name=sim-export-size] >> nth=${size === '1080p' ? 0 : 1}`)
  for (const [label, on] of [['Narration', narration], ['Background music', music], ['Sound effects', effects], ['Burned-in captions', captions]]) {
    const box = page.locator('.sim-export-dialog label.sim-export-radio', { hasText:label }).locator('input')
    if (await box.isChecked() !== on) await box.click()
  }
  const started = Date.now()
  const download = page.waitForEvent('download', { timeout:(timeline.total + 180) * 1000 })
  await page.click('.sim-export-dialog button:has-text("Start recording")')
  const ticker = setInterval(async () => { try { console.log(`  … ${name}: ${(await page.$eval('.sim-export-where', el => el.innerText)).replace(/\s+/g, ' ')}`) } catch { /* finishing */ } }, 30000)
  const file = await download.catch(error => { clearInterval(ticker); throw error })
  clearInterval(ticker)
  const path = join(OUT, `${name}-${file.suggestedFilename()}`)
  await file.saveAs(path)
  await page.waitForSelector('.sim-export-dialog dl.sim-export-facts', { timeout:20000 })
  const facts = await page.$eval('.sim-export-dialog', el => el.innerText)
  console.log(`  ${name}: saved ${path} (${(statSync(path).size / 1048576).toFixed(1)} MB) after ${((Date.now() - started) / 1000).toFixed(0)} s`)
  check(`${name}: descriptive file name`, /^GridSight-AI-3D-Product-Demo_Gitugu_300kW_\d{4}-\d\d-\d\d\.(webm|mp4)$/.test(file.suggestedFilename()), file.suggestedFilename())
  check(`${name}: the app reports a video track${narration || music ? ' and an audio track' : ''}`, facts.includes('Video ✓') && (!(narration || music) || facts.includes('Audio ✓')), facts.split('\n').filter(l => /Tracks|Video|Audio/.test(l)).join(' '))
  check(`${name}: no runtime errors while recording`, errors.length === 0, errors.join(' | '))
  await page.close()
  return { path, facts, format:format.text }
}

function probe(path) {
  const json = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path]))
  const video = json.streams.find(s => s.codec_type === 'video'), audio = json.streams.find(s => s.codec_type === 'audio')
  return { json, video, audio, duration:+json.format.duration }
}
function countFrames(path) {
  const out = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', path])
  return +out.trim()
}
/**
 * The first frame at or after `t` seconds: how much of its burned-in progress line is green (the compositor's own clock)
 * and its actual timestamp in the file. Converted to RGB before cropping one row (4:2:0 video can't crop to 1 px).
 */
function progressAt(path, t, width, height) {
  const out = spawnSync('ffmpeg', ['-v', 'info', '-ss', String(t), '-copyts', '-i', path, '-frames:v', '1', '-vf', `format=rgb24,showinfo,crop=${width}:1:0:${height - 3}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer:64 * 1024 * 1024 })
  const raw = out.stdout, pts = +(/pts_time:\s*([\d.]+)/.exec(out.stderr.toString())?.[1] ?? NaN)
  let green = 0
  for (let i = 0; i + 2 < raw.length; i += 3) { const r = raw[i], g = raw[i + 1], b = raw[i + 2]; if (g > 160 && r < 140 && b > 110 && b < 215) green++ }
  return { fraction:green / width, pts }
}
function speechOnsets(path) {
  const log = ffmpegLog(['-v', 'info', '-i', path, '-vn', '-af', 'silencedetect=noise=-38dB:d=0.3', '-f', 'null', '-'])
  return [...log.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1])
}
/** Highest true peak (dBTP) over the whole file. */
function truePeak(path) {
  const log = ffmpegLog(['-v', 'info', '-i', path, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'])
  const m = /True peak:\s+Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(log)
  return m ? +m[1] : null
}
function loudness(path, from, to) {
  const args = ['-v', 'info', ...(from !== undefined ? ['-ss', String(from), '-t', String(to - from)] : []), '-i', path, '-vn', '-af', 'ebur128', '-f', 'null', '-']
  const log = ffmpegLog(args)
  const m = [...log.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop()
  return m ? +m[1] : null
}

try {
  console.log(`Expected video: ${timeline.total.toFixed(1)} s (title ${timeline.title} s + walkthrough ${timeline.story.toFixed(1)} s + end ${timeline.end} s), verdict ${timeline.verdict}`)
  if (RUNS.includes('full')) {
    console.log('\n# Full presentation: WebM VP9/Opus, 1920×1080, narration + music + effects + captions')
    const out = await record({ name:'full', formatLabel:'WebM (VP9 + Opus)', size:'1080p' })
    if (out) {
      const p = probe(out.path)
      check('full: VP9 video at 1920×1080 (16:9)', p.video?.codec_name === 'vp9' && p.video.width === 1920 && p.video.height === 1080, `${p.video?.codec_name} ${p.video?.width}×${p.video?.height}`)
      check('full: Opus audio track present', p.audio?.codec_name === 'opus', `${p.audio?.codec_name} ${p.audio?.sample_rate} Hz ${p.audio?.channels} ch`)
      check('full: duration written into the file and matches the walkthrough (±3 s)', Number.isFinite(p.duration) && Math.abs(p.duration - timeline.total) < 3, `${p.duration.toFixed(2)} s vs ${timeline.total.toFixed(2)} s expected`)
      const frames = countFrames(out.path), fps = frames / p.duration
      check('full: frame rate at or below the 30 fps target', fps <= 30.5, `${frames} frames, ${fps.toFixed(1)} fps average`)
      console.log(`  info: average ${fps.toFixed(1)} fps (headless Chrome renders WebGL in software; a GPU machine records closer to 30 fps)`)
      // Each frame shows the walkthrough at the moment it started drawing and is stamped when the browser captures it, so
      // a frame can trail its timestamp by its own drawing time: allow 0.5 s, or 1.5 frame intervals if frames are slower.
      const samples = [3, 10, 30, 60, 90, 120, 150, 180, timeline.total - 6].filter(t => t < p.duration - 1)
      const drift = samples.map(t => { const f = progressAt(out.path, t, 1920, 1080); return { t:f.pts, drift:f.fraction * timeline.total - f.pts } }).filter(d => Number.isFinite(d.t))
      const worst = Math.max(...drift.map(d => Math.abs(d.drift))), allowed = Math.max(.5, 1.5 / fps)
      console.log(`  progress line vs frame timestamp: ${drift.map(d => `${d.t.toFixed(1)}s→${d.drift >= 0 ? '+' : ''}${d.drift.toFixed(2)}`).join(', ')}`)
      check(`full: picture keeps to the video clock (progress line within ${allowed.toFixed(2)} s of each frame's timestamp)`, drift.length === samples.length && worst < allowed, `worst ${worst.toFixed(2)} s over ${drift.length} frames`)
      const overall = loudness(out.path), music = loudness(out.path, .8, timeline.title - .4), speech = loudness(out.path, timeline.onsets[0].at, timeline.onsets[0].at + timeline.onsets[0].duration)
      console.log(`  loudness: whole video ${overall} LUFS · title card (music only) ${music} LUFS · first narration line ${speech} LUFS`)
      check('full: music sits well under the narration (≥ 10 LU quieter)', music !== null && speech !== null && speech - music >= 10, `${(speech - music).toFixed(1)} LU`)
      const peak = truePeak(out.path)
      check('full: overall level suitable for presentations (−20 to −14 LUFS)', overall !== null && overall >= -20 && overall <= -14, `${overall} LUFS`)
      check('full: no clipping risk (true peak at or below −1 dBTP)', peak !== null && peak <= -1, `${peak} dBTP`)
    }
  }
  if (RUNS.includes('voice')) {
    console.log('\n# Synchronisation: narration only (music and effects off), 1280×720')
    const out = await record({ name:'voice', formatLabel:'WebM (VP9 + Opus)', size:'720p', music:false, effects:false })
    if (out) {
      const p = probe(out.path)
      check('voice: 1280×720 video with Opus audio', p.video?.width === 1280 && p.video?.height === 720 && p.audio?.codec_name === 'opus')
      const heard = speechOnsets(out.path)
      const matches = timeline.onsets.map(o => { const near = heard.reduce((best, h) => Math.abs(h - o.at) < Math.abs(best - o.at) ? h : best, Infinity); return { ...o, heard:near, offset:near - o.at } })
      const offsets = matches.map(m => m.offset).filter(Number.isFinite)
      const within = offsets.filter(o => Math.abs(o) < .35).length
      const mean = offsets.reduce((a, b) => a + Math.abs(b), 0) / offsets.length
      console.log(`  ${timeline.onsets.length} lines expected, ${heard.length} speech onsets detected; |offset| mean ${mean.toFixed(3)} s, max ${Math.max(...offsets.map(Math.abs)).toFixed(3)} s`)
      for (const m of matches.filter(m => Math.abs(m.offset) >= .35)) console.log(`  off: ${m.scene}/${m.beat} expected ${m.at.toFixed(2)} s, heard ${m.heard.toFixed(2)} s`)
      check('voice: every narration line starts on its beat (≥ 90% within 0.35 s, mean under 0.15 s)', within / timeline.onsets.length >= .9 && mean < .15, `${within}/${timeline.onsets.length} within 0.35 s`)
    }
  }
  if (RUNS.includes('mp4')) {
    console.log('\n# MP4, 1280×720, where this browser can record it (H.264 + AAC, or H.264 + Opus where it has no AAC encoder)')
    const out = await record({ name:'mp4', formatLabel:/^MP4/, size:'720p' })
    if (out) {
      const p = probe(out.path), audio = out.format.includes('AAC') ? 'aac' : out.format.includes('Opus') ? 'opus' : null
      check(`mp4: the file has the codecs its label promises (${out.format})`, p.video?.codec_name === 'h264' && audio !== null && p.audio?.codec_name === audio, `${p.video?.codec_name}/${p.audio?.codec_name}`)
      if (audio === 'opus') check('mp4: the finished dialog says the sound is Opus, not AAC', out.facts.includes('Opus, not AAC'))
      check('mp4: duration matches the walkthrough (±3 s)', Math.abs(p.duration - timeline.total) < 3, `${p.duration.toFixed(2)} s`)
    }
  }
} finally {
  await browser.close(); await server.close()
}
const failed = results.filter(r => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} export checks passed`)
process.exit(failed.length ? 1 : 0)
