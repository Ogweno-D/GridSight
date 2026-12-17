// Expected timeline of the exported video for a site/load (default dashboard settings, 12:00, all sources on), for
// e2e/export.e2e.mjs. Run with: npx vite-node e2e/export-timeline.ts -- <siteId> <itLoadKw>
import { DEFAULT_SETTINGS } from '../src/lib/dashboard'
import { buildSimulation } from '../src/simulation/model'
import { buildStory } from '../src/simulation/story/script'
import { VOICE_LEAD, fitPlanToVoice, spokenBeat, storyTimeline } from '../src/simulation/audio/voiceover'
import { END_SECONDS, TITLE_SECONDS } from '../src/simulation/export/useVideoExport'

const [siteId = 'gitugu', load = '300'] = process.argv.slice(2).filter(arg => arg !== '--')
const sources = { solar:true, hydro:true, geothermal:true }
const model = buildSimulation({ siteId, itLoadKw:+load, hour:12, sources, settings:DEFAULT_SETTINGS })
const plan = fitPlanToVoice(buildStory(model, DEFAULT_SETTINGS, sources), model)
const { starts, total } = storyTimeline(plan)
const onsets = plan.scenes.flatMap((scene, i) => scene.beats.map(beat => {
  const spoken = spokenBeat(plan, model, i, beat)
  return { scene:scene.id, beat:beat.id, at:TITLE_SECONDS + starts[i] + beat.at + VOICE_LEAD, duration:spoken.clip?.duration ?? 0 }
}))
process.stdout.write(JSON.stringify({ title:TITLE_SECONDS, end:END_SECONDS, story:total, total:TITLE_SECONDS + total + END_SECONDS, verdict:plan.verdict, onsets }) + '\n')
