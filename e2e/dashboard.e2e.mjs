// Browser checks for the built dashboard, the Ask GridSight assistant and the 3D simulation.
// Run with `npm run test:e2e` (builds first). Uses an installed Chrome by default; set CHROME_PATH to use another
// Chromium binary, or run `npx playwright-core install chromium`.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const narrationManifest = JSON.parse(readFileSync(new URL('../src/simulation/audio/narration/manifest.json', import.meta.url), 'utf8'))
const server = await preview({ logLevel:'silent', preview:{ host:'127.0.0.1', port:4317, strictPort:false } })
const url = server.resolvedUrls.local[0]
const origin = new URL(url).origin

async function launch() {
  if (process.env.CHROME_PATH) return chromium.launch({ executablePath: process.env.CHROME_PATH })
  for (const options of [{ channel:'chrome' }, {}]) { try { return await chromium.launch(options) } catch { /* try next */ } }
  throw new Error('No Chromium found: install Google Chrome, set CHROME_PATH, or run `npx playwright-core install chromium`.')
}
const browser = await launch()

const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? ` — ${detail}` : ''}`) }
const externalHosts = new Set()
/** Opens the app with all non-local traffic blocked (map tiles, web fonts), so runs are deterministic and private. */
async function open(viewport, options = {}) {
  const page = await browser.newPage({ viewport, ...options })
  page.errors = []
  page.on('pageerror', error => page.errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(message.text())) page.errors.push(message.text()) })
  await page.route(request => !request.href.startsWith(origin), route => { externalHosts.add(new URL(route.request().url()).hostname); return route.abort() })
  await page.goto(url, { waitUntil:'networkidle' })
  await page.waitForSelector('.leaflet-marker-icon')
  return page
}
const rect = (page, selector) => page.$eval(selector, el => { const r = el.getBoundingClientRect(); return { x:r.x, y:r.y, r:r.right, b:r.bottom, w:r.width, h:r.height } })
const overlaps = (a, b) => a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y
const ask = async (page, question) => { await page.fill('.gs-chat-form textarea', question); await page.keyboard.press('Enter'); await page.waitForTimeout(120) }
const lastReply = page => page.$$eval('.gs-chat-assistant', els => els[els.length - 1].innerText)
const setRange = (page, label, value) => page.$eval(`input[aria-label="${label}"]`, (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles:true })) }, value)
const axeViolations = page => page.evaluate(async source => {
  if (!window.axe) eval(source)
  const report = await window.axe.run(document.querySelector('.gs-chat-panel'), { runOnly:['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] })
  return report.violations.map(v => `${v.id}: ${v.nodes.length} node(s)`)
}, axeSource)

try {
  // ── Existing dashboard ─────────────────────────────────────────────────────────
  {
    console.log('\n# Existing dashboard')
    const page = await open({ width:1440, height:900 })
    const doc = await page.evaluate(() => ({ title:document.title, lang:document.documentElement.lang, viewport:document.querySelector('meta[name=viewport]')?.content }))
    check('document has title, language and viewport', doc.title === 'GridSight AI' && doc.lang === 'en' && /width=device-width/.test(doc.viewport ?? ''), JSON.stringify(doc))
    const cards = () => page.$$eval('.card b', els => els.map(el => el.textContent))
    check('default ranking is unchanged', (await cards()).join(',') === 'Gitugu Mini-Grid,Lodwar KOSAP Solar Hub,Nanyuki Highland Micro-Grid,Kericho Small-Hydro & Tea Belt,Olkaria Geothermal Edge Zone,Ruiru Peri-Urban Hub', (await cards()).join(','))
    await setRange(page, 'Target compute load', 600)
    check('compute-load slider re-ranks sites', (await cards())[0] === 'Lodwar KOSAP Solar Hub')
    await setRange(page, 'Target compute load', 300)
    await page.click('nav button:has-text("New Investment Sites")')
    check('lens toggle re-ranks sites', (await cards())[0] === 'Lodwar KOSAP Solar Hub' && (await page.$eval('nav .active', el => el.textContent)) === 'New Investment Sites')
    await page.click('nav button:has-text("Surplus Energy Sites")')
    await page.click('.card:has-text("Ruiru")')
    check('candidate card selects a site', (await page.$eval('aside.details h2', el => el.textContent)) === 'Ruiru Peri-Urban Hub')
    await page.click('.leaflet-marker-icon >> nth=0')
    check('map marker selects a site', (await page.$eval('aside.details h2', el => el.textContent)) === 'Gitugu Mini-Grid')
    await page.click('button.agent')
    check('Decision Agent still opens', (await page.$eval('.agent-copy', el => el.innerText)).includes('Reasoning'))
    const spacing = () => page.evaluate(() => { const [a, b] = [...document.querySelectorAll('.leaflet-marker-icon')].map(m => m.getBoundingClientRect()); return Math.hypot(a.x - b.x, a.y - b.y) })
    const before = await spacing()
    await page.keyboard.press('Escape')
    await page.click('.leaflet-control-zoom-in', { timeout:2000 }).catch(() => {})
    await page.waitForTimeout(400)
    check('map zoom-in button is reachable and zooms', Math.abs((await spacing()) / before - 2) < 0.1)
    check('no runtime errors', page.errors.length === 0, page.errors.join(' | '))
    await page.close()
  }

  // ── Assistant layout and accessibility at each size ────────────────────────────
  const sizes = [['desktop', { width:1440, height:900 }], ['laptop', { width:1100, height:720 }], ['tablet', { width:1000, height:800 }], ['phone', { width:390, height:844 }, { isMobile:true, hasTouch:true, deviceScaleFactor:2 }]]
  for (const [name, viewport, options] of sizes) {
    console.log(`\n# Assistant: ${name} ${viewport.width}x${viewport.height}`)
    const page = await open(viewport, options)
    const launcher = await rect(page, '.gs-chat-launcher')
    check(`${name}: launcher is on screen`, launcher.x >= 0 && launcher.r <= viewport.width && launcher.b <= viewport.height)
    await page.click('.gs-chat-launcher')
    const panel = await rect(page, '.gs-chat-panel')
    check(`${name}: panel fits the viewport`, panel.x >= 0 && panel.y >= 0 && panel.r <= viewport.width + 0.5 && panel.b <= viewport.height + 0.5, JSON.stringify(panel))
    check(`${name}: focus moves to the question box`, await page.evaluate(() => document.activeElement?.tagName === 'TEXTAREA'))
    if (viewport.width > 1050) for (const region of ['aside.details', 'aside.controls', 'header', '.map-title']) check(`${name}: panel leaves ${region} uncovered`, !overlaps(panel, await rect(page, region)))
    if (name === 'phone') check('phone: panel is a full-width bottom sheet', panel.x === 0 && Math.round(panel.w) === viewport.width && Math.round(panel.b) === viewport.height)
    await ask(page, 'Why does Ruiru fail?')
    const reply = await lastReply(page)
    check(`${name}: answer quotes engine figures`, reply.includes('270 kW') && reply.includes('3,800 people/km²'))
    await ask(page, 'Compare Gitugu and Ruiru')
    const overflow = await page.$eval('.gs-chat-log', el => el.scrollWidth - el.clientWidth)
    check(`${name}: conversation has no horizontal overflow`, overflow <= 1, String(overflow))
    const violations = await axeViolations(page)
    check(`${name}: axe-core finds no WCAG 2.1 A/AA issues in the assistant`, violations.length === 0, violations.join('; '))
    await page.keyboard.press('Escape')
    const closed = await page.waitForFunction(() => document.querySelector('.gs-chat-panel').hidden && document.activeElement?.classList.contains('gs-chat-launcher'), null, { timeout:2000 }).then(() => true, () => false)
    check(`${name}: Escape closes and returns focus to the launcher`, closed)
    check(`${name}: no runtime errors`, page.errors.length === 0, page.errors.join(' | '))
    await page.close()
  }

  // ── Assistant drives the real dashboard ────────────────────────────────────────
  {
    console.log('\n# Assistant interactions')
    const page = await open({ width:1440, height:900 })
    let requests = 0
    page.on('request', () => { requests++ })
    const loadLabel = () => page.$eval('.controls label strong', el => el.textContent)
    await page.click('.gs-chat-launcher')
    await ask(page, 'set the load to 600 kW')
    check('command moves the dashboard slider', (await loadLabel()) === '600 kW' && (await page.$eval('input[aria-label="Target compute load"]', el => el.value)) === '600')
    check('dashboard re-ranks and the reply matches it', (await page.$eval('.card b', el => el.textContent)) === 'Lodwar KOSAP Solar Hub' && (await lastReply(page)).includes('New top site: Lodwar KOSAP Solar Hub'))
    await page.click('.gs-chat-actions button:has-text("Undo")')
    check('Undo restores the dashboard', (await loadLabel()) === '300 kW')
    await ask(page, 'select Olkaria')
    check('select command updates drawer and card', (await page.$eval('aside.details h2', el => el.textContent)) === 'Olkaria Geothermal Edge Zone' && (await page.$eval('.card.selected b', el => el.textContent)) === 'Olkaria Geothermal Edge Zone')
    await ask(page, 'why does it fail?')
    check('follow-up “it” refers to the last site', (await lastReply(page)).includes('14° is steeper than the 12° limit'))
    await ask(page, 'switch to new investment sites')
    check('lens command toggles the header switch', (await page.$eval('nav .active', el => el.textContent)) === 'New Investment Sites')
    await ask(page, 'reset')
    check('reset restores default settings', (await page.$eval('nav .active', el => el.textContent)) === 'Surplus Energy Sites' && (await loadLabel()) === '300 kW')
    await page.click('.card:has-text("Ruiru")')
    check('context bar follows manual selection', (await page.$eval('.gs-chat-context', el => el.textContent)).includes('Ruiru Peri-Urban Hub'))
    await ask(page, 'is this site suitable?')
    check('“this site” means the dashboard selection', (await lastReply(page)).includes('Ruiru Peri-Urban Hub'))
    await setRange(page, 'Max Population Density (people/km²)', 4000)
    check('earlier answers are flagged once settings change', (await page.$$eval('.gs-chat-basis', els => els.length)) > 0)
    await page.click('.gs-chat-suggestions button >> nth=0')
    await page.waitForTimeout(120)
    check('suggestion chip asks a question and keeps focus in the assistant', await page.evaluate(() => document.activeElement?.tagName === 'TEXTAREA'))
    check('answering questions makes no network requests', requests === 0, `${requests} request(s)`)
    await page.keyboard.press('Escape')
    await page.click('.gs-chat-ask')
    await page.waitForTimeout(150)
    const latest = await page.$eval('.gs-chat-log', log => { const last = log.lastElementChild; return { gap:last.offsetTop - log.scrollTop, heading:last.querySelector('h3')?.textContent } })
    check('drawer “Ask GridSight about …” opens a plain-language explanation in view', latest.heading === 'Ruiru Peri-Urban Hub' && latest.gap >= 0 && latest.gap <= 12, JSON.stringify(latest))
    await page.close()
  }

  // ── Phone navigation ───────────────────────────────────────────────────────────
  {
    console.log('\n# Phone navigation')
    const page = await open({ width:390, height:844 }, { isMobile:true, hasTouch:true, deviceScaleFactor:2 })
    await page.click('.gs-chat-launcher')
    await ask(page, 'Tell me about Lodwar')
    await page.click('.gs-chat-actions button:has-text("Select Lodwar")')
    await ask(page, 'open the site details')
    await page.waitForTimeout(900)
    check('phone: “open the site details” closes the sheet', await page.$eval('.gs-chat-panel', el => el.hidden))
    check('phone: page scrolls to the site details', Math.abs(await page.$eval('aside.details', el => el.getBoundingClientRect().top)) < 60)
    check('phone: focus lands on the site name', await page.evaluate(() => document.activeElement?.textContent === 'Lodwar KOSAP Solar Hub'))
    await page.close()
  }

  // ── 3D simulation ──────────────────────────────────────────────────────────────
  {
    console.log('\n# 3D simulation')
    const simText = page => page.$eval('.sim-panel-metrics', el => el.innerText)
    const labelBox = (page, title) => page.evaluate(t => { const el = [...document.querySelectorAll('.sim-label')].find(l => l.querySelector('b')?.textContent === t && l.style.display !== 'none'); if (!el) return null; const r = el.getBoundingClientRect(); return { x:r.x + r.width / 2, y:r.y + r.height / 2 } }, title)
    // Counts distinct colours sampled from the WebGL canvas inside an animation frame (before the buffer is cleared).
    const readColours = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => {
      const canvas = document.querySelector('canvas.sim-canvas'); const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl')
      if (!gl) return resolve(0)
      const colours = new Set(), px = new Uint8Array(4)
      for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) { gl.readPixels(Math.floor(canvas.width * i / 20), Math.floor(canvas.height * j / 20), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); colours.add(px.join(',')) }
      resolve(colours.size)
    })))
    const nextFrames = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    // On slow (software) GPUs the scene drops to on-demand drawing, so nudge the hour to force a frame before reading again.
    const sceneColours = async page => {
      for (const hour of [null, 13, 12]) { if (hour !== null) await setRange(page, 'Time of day (hour)', hour); const n = await readColours(page); if (n > 25) return n }
      return 0
    }
    const page = await open({ width:1440, height:900 })
    const warnings = []
    page.on('console', message => { if (message.type() === 'warning' && !/ReadPixels|GPU stall/.test(message.text())) warnings.push(message.text()) })
    check('dashboard header shows a “3D Simulation” link', await page.isVisible('header a.sim-link:has-text("3D Simulation")'))
    await setRange(page, 'Target compute load', 500)
    await page.click('.card:has-text("Lodwar")')
    await page.click('header a.sim-link')
    await page.waitForSelector('canvas.sim-canvas', { timeout:20000 })
    await page.waitForTimeout(1200)
    check('link opens the 3D simulation route', page.url().endsWith('#/simulation') && (await page.title()) === '3D Simulation · GridSight AI')
    check('focus moves to the simulation heading', await page.evaluate(() => document.activeElement?.textContent?.trim() === '3D simulation'))
    check('the 3D scene renders (WebGL canvas is not blank)', (await sceneColours(page)) > 25)
    check('opens with the dashboard’s selected site and compute load', (await page.$eval('.sim-controls select', el => el.value)) === 'lodwar' && (await page.$eval('input[aria-label="Compute demand (kW)"]', el => el.value)) === '500')
    let text = await simText(page)
    check('figures are the site’s dataset values', ['1,200 kW', '190 kW', '680 kW', '22 km to fibre', 'Dataset · Pending verification'].every(value => text.includes(value)), text.slice(0, 400))
    check('engine result matches: passes, 180 kW remaining', text.includes('Passes all hard gates') && text.includes('Remaining potential surplus\n180 kW'))
    let requests = 0
    page.on('request', () => { requests++ })
    await setRange(page, 'Compute demand (kW)', 700)
    text = await simText(page)
    check('raising compute demand fails the power gate via the engine', text.includes('Fails a hard gate') && text.includes('Power: 680 kW vs needed 700 kW') && text.includes('Shortfall\n20 kW'))
    check('scene status and data-centre label follow the engine', (await page.$eval('.sim-chip', el => el.innerText)).includes('Fails a gate at 700 kW') && Boolean(await labelBox(page, 'AI inference data centre')) && (await page.$eval('.sim-labels', el => el.innerText)).includes('Shortfall 20 kW'))
    await page.selectOption('.sim-controls select', 'gitugu')
    await setRange(page, 'Compute demand (kW)', 300)
    text = await simText(page)
    check('rank and score match the dashboard (Gitugu #1, 74.3/100 at 300 kW)', text.includes('Rank #1 of 6') && text.includes('score 74.3/100'))
    await page.getByRole('switch', { name:/Solar generation/ }).click(); await nextFrames(page)
    check('switching off an illustrative source changes no figures', (await simText(page)) === text && !(await labelBox(page, 'Solar farm')))
    await page.getByRole('switch', { name:/Hydro generation/ }).click()
    text = await simText(page)
    check('switching off the dataset source runs an engine scenario', text.includes('Scenario: hydro switched off') && text.includes('Power: 0 kW vs needed 300 kW') && text.includes('Fails a hard gate'))
    await page.getByRole('switch', { name:/Battery storage/ }).click()
    await page.getByRole('switch', { name:/Community demand/ }).click(); await nextFrames(page)
    check('battery and community layers hide their scene objects', !(await labelBox(page, 'Battery storage')) && !(await labelBox(page, 'Community demand')))
    const a = await labelBox(page, 'Substation'), b = await labelBox(page, 'AI inference data centre')
    await page.click('button[aria-label="Zoom in"]'); await page.waitForTimeout(900)
    const a2 = await labelBox(page, 'Substation'), b2 = await labelBox(page, 'AI inference data centre')
    check('zoom-in button zooms the scene', Math.abs(Math.hypot(a2.x - b2.x, a2.y - b2.y) / Math.hypot(a.x - b.x, a.y - b.y) - 1.25) < 0.08)
    const canvas = await rect(page, 'canvas.sim-canvas')
    await page.mouse.move(canvas.x + canvas.w / 2, canvas.y + canvas.h / 2); await page.mouse.down(); await page.mouse.move(canvas.x + canvas.w / 2 + 160, canvas.y + canvas.h / 2 + 20, { steps:8 }); await page.mouse.up(); await page.waitForTimeout(600)
    const a3 = await labelBox(page, 'Substation')
    check('dragging orbits the camera', Math.hypot(a3.x - a2.x, a3.y - a2.y) > 20)
    await page.click('button:has-text("Reset simulation")'); await page.waitForTimeout(900)
    const a4 = await labelBox(page, 'Substation')
    text = await simText(page)
    check('reset restores the opening site, load, layers and camera', (await page.$eval('.sim-controls select', el => el.value)) === 'lodwar' && text.includes('Remaining potential surplus\n180 kW') && Boolean(await labelBox(page, 'Battery storage')) && Math.hypot(a4.x - a.x, a4.y - a.y) < 3)
    // Read the request count before axe runs: axe re-fetches cross-origin stylesheets (the web-font CSS) for its contrast check.
    const interactionRequests = requests
    const simViolations = await page.evaluate(async source => { if (!window.axe) eval(source); const report = await window.axe.run(document, { runOnly:['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }); return report.violations.map(v => `${v.id}: ${v.nodes.length} node(s)`) }, axeSource)
    check('axe-core finds no WCAG 2.1 A/AA issues on the simulation page', simViolations.length === 0, simViolations.join('; '))
    check('simulation makes no network requests while interacting', interactionRequests === 0, `${interactionRequests} request(s)`)
    await page.click('nav a:has-text("Dashboard")')
    await page.waitForSelector('.leaflet-marker-icon')
    check('Dashboard link returns with its state kept and focus on the 3D link', (await page.$eval('aside.details h2', el => el.textContent)) === 'Lodwar KOSAP Solar Hub' && (await page.$eval('.controls label strong', el => el.textContent)) === '500 kW' && await page.evaluate(() => document.activeElement?.classList.contains('sim-link')))
    check('leaving the simulation removes its canvas', (await page.$$('canvas.sim-canvas')).length === 0)
    for (let i = 0; i < 6; i++) { await page.click('header a.sim-link'); await page.waitForSelector('canvas.sim-canvas'); await page.waitForTimeout(150); await page.goBack(); await page.waitForSelector('.leaflet-marker-icon') }
    check('repeated visits release WebGL contexts (no context warnings)', !warnings.some(w => /context/i.test(w)), warnings.join(' | '))
    check('simulation: no runtime errors', page.errors.length === 0, page.errors.join(' | '))
    await page.close()

    for (const [name, viewport, options] of [['laptop', { width:1280, height:720 }], ['tablet', { width:1024, height:768 }], ['phone', { width:390, height:844 }, { isMobile:true, hasTouch:true, deviceScaleFactor:2 }]]) {
      const view = await open(viewport, options)
      check(`${name}: 3D link is visible in the dashboard header`, await view.isVisible('header a.sim-link'))
      await view.click('header a.sim-link')
      await view.waitForSelector('canvas.sim-canvas', { timeout:20000 })
      await view.waitForTimeout(800)
      const stage = await rect(view, '.sim-stage'), controls = await rect(view, '.sim-panel-controls'), metrics = await rect(view, '.sim-panel-metrics')
      const overflow = await view.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      check(`${name}: no horizontal overflow and panels don’t cover the scene`, overflow <= 0 && !overlaps(stage, controls) && !overlaps(stage, metrics), JSON.stringify({ overflow, stage, controls, metrics }))
      const overlays = await view.evaluate(() => ['.sim-chip', '.sim-camera', '.sim-legend'].map(s => { const r = document.querySelector(s).getBoundingClientRect(), st = document.querySelector('.sim-stage').getBoundingClientRect(); return r.x >= st.x && r.right <= st.right + .5 && r.y >= st.y && r.bottom <= st.bottom + .5 }))
      check(`${name}: chip, camera toolbar and legend sit inside the scene`, overlays.every(Boolean))
      if (name === 'phone') check('phone: scene comes first, controls below', stage.y < controls.y && stage.w === viewport.width)
      else if (viewport.width > 1100) check(`${name}: scene sits between the panels and gets most of the width`, controls.r <= stage.x + .5 && stage.r <= metrics.x + .5 && stage.w > viewport.width / 2)
      else check(`${name}: scene takes the full width above the panels`, stage.w === viewport.width && stage.b <= controls.y + 1)
      check(`${name}: no runtime errors`, view.errors.length === 0, view.errors.join(' | '))
      await view.close()
    }

    const noWebgl = await browser.newPage({ viewport:{ width:1280, height:800 } })
    noWebgl.errors = []
    noWebgl.on('pageerror', error => noWebgl.errors.push(error.message))
    await noWebgl.addInitScript(() => { const original = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/i.test(type) ? null : original.call(this, type, ...rest) } })
    await noWebgl.route(request => !request.href.startsWith(origin), route => route.abort())
    await noWebgl.goto(url + '#/simulation', { waitUntil:'networkidle' })
    await noWebgl.waitForSelector('.sim-panel-metrics')
    check('without WebGL a fallback message shows and the figures still work', (await noWebgl.$eval('.sim-fallback', el => el.innerText)).includes('3D view unavailable') && (await noWebgl.$eval('.sim-panel-metrics', el => el.innerText)).includes('Passes all hard gates') && noWebgl.errors.length === 0, noWebgl.errors.join(' | '))
    await noWebgl.close()
  }

  // ── Community Impact ───────────────────────────────────────────────────────────
  {
    console.log('\n# Community Impact')
    const frames = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const panelText = page => page.$eval('.sim-impact', el => el.innerText)
    const pinFoot = (page, id) => page.$eval(`.sim-pin[data-hotspot="${id}"]`, el => { const r = el.parentElement.getBoundingClientRect(); return { x:r.x + r.width / 2, y:r.bottom + 5 } })
    const activate = async (page, id) => { await page.focus(`.sim-pin[data-hotspot="${id}"]`); await page.keyboard.press('Enter'); await page.waitForTimeout(900); await frames(page) }
    const page = await open({ width:1440, height:900 })
    await page.click('header a.sim-link')
    await page.waitForSelector('canvas.sim-canvas', { timeout:20000 })
    await page.waitForTimeout(1200)
    let requests = 0
    page.on('request', () => { requests++ })
    const pins = await page.$$eval('.sim-pin', els => els.map(el => el.dataset.hotspot))
    check('Community Impact pins mark homes, businesses, school, clinic, energy, grid, data centre and fibre', pins.length === 9 && ['homes', 'shops', 'market', 'school', 'clinic', 'energy', 'grid', 'dataCentre', 'fibre'].every(id => pins.includes(id)), pins.join(','))
    check('the Community Impact panel starts minimised so the scene stays clear', await page.isVisible('.sim-impact-pill') && !(await page.$('.sim-impact')))
    const metrics = await page.$eval('.sim-panel-metrics', el => el.innerText)
    check('live metrics count the opportunities: 6 potential, 0 direct', metrics.includes('Community impact opportunities\n6 potential') && metrics.includes('0 direct (no agreements on record)'))
    const foot = await pinFoot(page, 'homes')
    await page.mouse.click(foot.x, foot.y); await page.waitForTimeout(1200); await frames(page)
    let text = await panelText(page)
    check('clicking a home in the 3D scene opens its explanation', text.includes('Homes') && text.includes('Reliable electricity matters to households'), text.slice(0, 200))
    check('home explanation separates today’s data from possible future improvements', /today, in gridsight’s data/i.test(text) && text.includes('190 kW') && /possible in future/i.test(text) && text.includes('The data centre does not supply electricity to homes.') && text.includes('Electricity prices will not necessarily fall.'))
    check('the clicked building’s pin is marked as selected', (await page.$eval('.sim-pin[data-hotspot="homes"]', el => el.getAttribute('aria-pressed'))) === 'true')
    const explanations = [['dataCentre', 'not everyone will get a job'], ['energy', 'additional customer for potential surplus'], ['school', 'No training partnership is on record'], ['shops', 'No supplier or procurement agreement is on record']]
    const opened = []
    for (const [id, phrase] of explanations) { await activate(page, id); opened.push((await panelText(page)).includes(phrase)) }
    check('pins open plain-language explanations for the data centre, energy facility, school and shops (keyboard)', opened.every(Boolean), JSON.stringify(opened))
    await page.click('.sim-impact button:has-text("All benefits")'); await frames(page)
    text = await panelText(page)
    check('overview lists all six benefits as potential, with no direct benefits on record', ['A · Local employment', 'B · Opportunities for local businesses', 'C · Better use of renewable energy', 'D · Infrastructure development', 'E · Skills and technology', 'F · Local economic activity'].every(t => text.includes(t)) && text.includes('Direct benefits: none on record') && (await page.$$('.sim-impact-tiles .sim-tier-potential')).length === 6)
    check('overview puts community demand first and labels the three benefit tiers', text.includes('Community first.') && text.includes('190 kW is counted first') && text.includes('never takes power from existing household or community demand') && ['Direct', 'Potential', 'Illustrative'].every(t => text.includes(t)))
    await setRange(page, 'Compute demand (kW)', 900); await frames(page)
    text = await panelText(page)
    check('raising compute demand past the surplus puts every benefit on hold via the engine', text.includes('does not pass Gitugu') && (await page.$$('.sim-impact-tiles .sim-tier-hold')).length === 6 && (await page.$eval('.sim-panel-metrics', el => el.innerText)).includes('6 on hold'))
    await page.click('.sim-impact-tiles button:has-text("C · Better use")'); await frames(page)
    check('energy benefit explains the shortfall without taking from the community', (await panelText(page)).includes('GridSight never makes up the difference from community demand'))
    await setRange(page, 'Compute demand (kW)', 300); await frames(page)
    const pinCentre = id => page.$eval(`.sim-pin[data-hotspot="${id}"]`, el => { const r = el.getBoundingClientRect(); return { x:r.x + r.width / 2, y:r.y + r.height / 2 } })
    const a = await pinCentre('energy')
    await page.click('.sim-impact button:has-text("Show in 3D")'); await page.waitForTimeout(1200); await frames(page)
    const b = await pinCentre('energy'), panel = await rect(page, '.sim-impact'), view = await rect(page, '.sim-stage')
    check('“Show in 3D” brings the benefit’s place into view beside the panel', Math.hypot(b.x - a.x, b.y - a.y) > 30 && b.x > view.x && b.x < panel.x && b.y > view.y && b.y < view.b, JSON.stringify({ a, b, panel:panel.x }))
    const canvas = await rect(page, 'canvas.sim-canvas')
    const before = await panelText(page)
    await page.mouse.move(canvas.x + 120, canvas.y + canvas.h - 160); await page.mouse.down(); await page.mouse.move(canvas.x + 300, canvas.y + canvas.h - 140, { steps:8 }); await page.mouse.up(); await page.waitForTimeout(500)
    check('dragging the scene orbits without changing the selection', (await panelText(page)) === before)
    const interactionRequests = requests
    const violations = await page.evaluate(async source => { if (!window.axe) eval(source); const report = await window.axe.run(document, { runOnly:['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }); return report.violations.map(v => `${v.id}: ${v.nodes.length} node(s) ${v.nodes.slice(0, 2).map(n => n.target.join(' ')).join(', ')}`) }, axeSource)
    check('axe-core finds no WCAG 2.1 A/AA issues with the Community Impact panel open', violations.length === 0, violations.join('; '))
    check('Community Impact makes no network requests', interactionRequests === 0, `${interactionRequests} request(s)`)
    await page.click('.sim-impact button[aria-label="Minimise Community Impact panel"]')
    check('the panel minimises back to the pill', await page.isVisible('.sim-impact-pill') && !(await page.$('.sim-impact')))
    await page.getByRole('switch', { name:/Community Impact/ }).click(); await frames(page)
    check('the Community Impact switch hides pins and panel; figures stay the same', !(await page.isVisible('.sim-pin')) && !(await page.$('.sim-impact-pill')) && (await page.$eval('.sim-panel-metrics', el => el.innerText)).includes('Remaining potential surplus\n120 kW'))
    await page.click('button:has-text("Reset simulation")'); await page.waitForTimeout(900)
    check('reset brings the Community Impact pins back, minimised', await page.isVisible('.sim-pin[data-hotspot="homes"]') && await page.isVisible('.sim-impact-pill'))
    check('Community Impact: no runtime errors', page.errors.length === 0, page.errors.join(' | '))
    await page.close()

    const phone = await open({ width:390, height:844 }, { isMobile:true, hasTouch:true, deviceScaleFactor:2 })
    await phone.click('header a.sim-link')
    await phone.waitForSelector('canvas.sim-canvas', { timeout:20000 })
    await phone.waitForTimeout(900)
    await phone.tap('.sim-pin[data-hotspot="dataCentre"]'); await phone.waitForTimeout(1200)
    const stage = await rect(phone, '.sim-stage'), sheet = await rect(phone, '.sim-impact')
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    check('phone: tapping a pin opens a sheet inside the scene with the explanation', sheet.y >= stage.y && sheet.b <= stage.b + .5 && sheet.h < stage.h * .6 && overflow <= 0 && (await panelText(phone)).includes('AI inference data centre'), JSON.stringify({ stage, sheet, overflow }))
    check('phone: Community Impact has no runtime errors', phone.errors.length === 0, phone.errors.join(' | '))
    await phone.close()
  }

  // ── See GridSight in Action (walkthrough) ─────────────────────────────────────────────
  {
    console.log('\n# See GridSight in Action')
    const story = page => page.$eval('.sim-story', el => ({ scene:el.dataset.scene, beat:el.dataset.beat, verdict:el.dataset.verdict, text:el.innerText }))
    const labelShown = (page, title) => page.evaluate(t => [...document.querySelectorAll('.sim-label')].some(l => l.querySelector('b')?.textContent === t && l.style.display !== 'none' && l.getBoundingClientRect().width > 0), title)
    const progress = page => page.$eval('.sim-story-progress span', el => el.style.transform)
    const goto = async (page, n) => { await page.click(`.sim-story-dots button[aria-label^="Scene ${n}:"]`); await page.waitForTimeout(250) }
    const openSimulation = async (viewport, options) => {
      const view = await open(viewport, options)
      // The 3D page prefetches its bundled narration chunk on open; wait for it so later request counts are exact.
      const narration = view.waitForResponse(response => /\/assets\/narrationData-[\w-]+\.js$/.test(response.url()), { timeout:20000 })
      await view.click('header a.sim-link'); await view.waitForSelector('canvas.sim-canvas', { timeout:20000 }); await narration; await view.waitForTimeout(600)
      return view
    }
    const page = await openSimulation({ width:1440, height:900 })
    check('stage offers “See GridSight in Action”', await page.isVisible('button.sim-story-cta:has-text("See GridSight in Action")'))
    let requests = 0
    page.on('request', () => { requests++ })
    await page.click('button.sim-story-cta')
    await page.waitForSelector('.sim-story')
    let s = await story(page)
    check('walkthrough opens on scene 1 with the site’s county', s.scene === 'community' && s.text.includes('Scene 1 of 7') && s.text.includes('Mathioya, Murang\'a'), s.text.slice(0, 200))
    check('focus moves to the walkthrough’s play/pause control', await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Pause walkthrough'))
    // Sound and captions (the CTA click is the user gesture that unlocks audio).
    check('sound controls appear with the walkthrough (mute, captions, settings)', await page.isVisible('.sim-audio button[aria-label="Mute sound"]') && await page.isVisible('.sim-audio button[aria-label="Captions"][aria-pressed="true"]') && await page.isVisible('.sim-audio button[aria-label="Sound settings"]'))
    await page.waitForFunction(() => document.querySelector('.sim-audio')?.dataset.status === 'speaking', null, { timeout:6000 }).catch(() => {})
    check('narration starts playing after the click (status: Narrating)', await page.$eval('.sim-audio', el => el.dataset.status) === 'speaking', await page.$eval('.sim-audio', el => el.dataset.status))
    // Captions advance with the voice, so accept any part of scene 1's narration (from the bundled manifest).
    const sceneOneLines = Object.entries(narrationManifest.lines).filter(([id]) => id.startsWith('community.')).map(([, line]) => line.text)
    const caption = await page.waitForFunction(() => document.querySelector('.sim-captions p')?.innerText.trim() || false, null, { timeout:6000 }).then(handle => handle.jsonValue(), () => '')
    check('captions show the spoken line, above the story card', caption.length > 0 && sceneOneLines.some(text => text.includes(caption)) && await page.evaluate(() => document.querySelector('.sim-captions p').getBoundingClientRect().bottom <= document.querySelector('.sim-story').getBoundingClientRect().top), caption)
    await page.click('.sim-audio button[aria-label="Mute sound"]')
    check('mute: label flips to “Unmute sound” and status says Muted', await page.isVisible('.sim-audio button[aria-label="Unmute sound"]') && await page.$eval('.sim-audio', el => el.dataset.status) === 'muted')
    // (Between two lines the caption is briefly empty, so wait for the next one.)
    check('captions keep running while muted', await page.waitForFunction(() => (document.querySelector('.sim-captions')?.innerText.trim().length ?? 0) > 0, null, { timeout:6000 }).then(() => true, () => false))
    await page.click('.sim-audio button[aria-label="Unmute sound"]')
    await page.click('.sim-audio button[aria-label="Captions"]')
    check('captions can be switched off', (await page.$$('.sim-captions')).length === 0 && await page.isVisible('.sim-audio button[aria-label="Captions"][aria-pressed="false"]'))
    await page.click('.sim-audio button[aria-label="Captions"]')
    await page.click('.sim-audio button[aria-label="Sound settings"]')
    // Read together with the scene on the card: the story keeps playing, so it may have moved past scene 1 by now.
    const panel = await page.$eval('.sim-audio-panel', el => ({ volume:Boolean(el.querySelector('input[type=range][aria-label="Volume"]')), boxes:[...el.querySelectorAll('label.sim-audio-check')].map(l => l.innerText.trim()), replay:el.querySelector('.sim-audio-replay')?.innerText ?? '', scene:document.querySelector('.sim-story-kicker b')?.textContent ?? '' })).catch(() => null)
    check('sound settings: volume, narration, music, effects, captions and replay-this-scene', panel && panel.volume && panel.boxes.join('|') === 'Narration|Background music|Sound effects|Captions' && panel.scene.length > 0 && panel.replay.includes(`Replay “${panel.scene}” with narration`), JSON.stringify(panel))
    await page.keyboard.press('Escape')
    check('Escape closes sound settings and returns focus to its button', (await page.$$('.sim-audio-panel')).length === 0 && await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Sound settings'))
    await page.click('button[aria-label="Pause walkthrough"]'); await page.waitForTimeout(300)
    check('pausing the walkthrough pauses the sound', await page.$eval('.sim-audio', el => el.dataset.status) === 'paused')
    await page.click('button[aria-label="Play walkthrough"]')
    // The sound checks take a while in a software-rendered browser; start scene 1 again so the checks below begin where
    // they would without them.
    await goto(page, 1)
    check('legend, Community Impact pins and panel step aside during the walkthrough', !(await page.isVisible('.sim-legend')) && !(await page.isVisible('.sim-impact-pill')) && !(await page.$('.sim-impact')) && !(await page.isVisible('.sim-pin')))
    const p0 = await progress(page); await page.waitForTimeout(1200); const p1 = await progress(page)
    check('the story plays on its own (progress advances)', p0 !== p1, `${p0} → ${p1}`)
    await page.click('button[aria-label="Pause walkthrough"]')
    const p2 = await progress(page); await page.waitForTimeout(1000)
    check('pause stops the story', (await progress(page)) === p2 && await page.isVisible('button[aria-label="Play walkthrough"]'))
    await page.click('button[aria-label="Play walkthrough"]')
    await page.click('button[aria-label="Next scene"]'); await page.waitForTimeout(250)
    check('next scene: where the energy comes from', (await story(page)).scene === 'energy')
    await page.click('button[aria-label="Previous scene"]'); await page.waitForTimeout(250)
    check('previous scene returns to the community', (await story(page)).scene === 'community')
    await goto(page, 3)
    s = await story(page)
    check('scene 3 lists the seven GridSight checks', s.scene === 'analysis' && (await page.$$('.sim-story-steps li')).length === 7)
    await goto(page, 4)
    s = await story(page)
    check('a passing site (Gitugu, 300 kW) gets the proposed-implementation scene, marked illustrative', s.verdict === 'viable' && s.text.includes('Building it: a proposed scenario') && /nothing here has been built/i.test(s.text))
    await goto(page, 6)
    s = await story(page)
    check('community scene marks opportunities as potential, not commitments', s.scene === 'benefits' && s.text.includes('Not commitments or verified outcomes') && s.text.includes('Potential'))
    await goto(page, 5)
    await setRange(page, 'Walkthrough compute demand (kW)', 500); await page.waitForTimeout(250)
    s = await story(page)
    check('raising compute demand past the surplus turns the running facility into “why it can’t run”', s.verdict === 'blocked' && s.text.includes('Why it can’t run here') && s.text.includes('420 kW of potential surplus can’t power 500 kW'), s.text.slice(0, 300))
    await setRange(page, 'Compute demand (kW)', 300)
    await page.selectOption('.sim-controls select', 'ruiru'); await page.waitForTimeout(250)
    await goto(page, 4)
    s = await story(page)
    check('a site failing its gates is never built (Ruiru: implementation on hold)', s.verdict === 'blocked' && s.text.includes('Implementation on hold') && s.text.includes('No construction: Ruiru fails the power and density gates'), s.text.slice(0, 300))
    await goto(page, 7); await page.waitForTimeout(400)
    check('final picture for a failing site shows no data centre', !(await labelShown(page, 'AI inference data centre')))
    check('failing site offers an engine-backed alternative', await page.isVisible('button:has-text("Replay with Gitugu")'))
    await page.click('button:has-text("Replay with Gitugu")'); await page.waitForTimeout(300)
    s = await story(page)
    check('“Replay with Gitugu” switches site and restarts the story', s.scene === 'community' && (await page.$eval('.sim-controls select', el => el.value)) === 'gitugu')
    await goto(page, 7); await page.waitForTimeout(2600)
    check('final picture for a passing site shows the facility with the community', (await labelShown(page, 'AI inference data centre')) && (await labelShown(page, 'Community demand')))
    // The summary is the scene's second beat; with narration on, the first beat lasts as long as its spoken line.
    await page.waitForFunction(() => document.querySelector('.sim-story')?.innerText.includes('#1 of 6 · 74.3/100'), null, { timeout:15000 }).catch(() => {})
    check('final summary uses engine figures (rank #1 of 6 · 74.3/100)', await page.$eval('.sim-story', el => el.innerText.includes('#1 of 6 · 74.3/100')))
    const interactionRequests = requests
    const violations = await page.evaluate(async source => { if (!window.axe) eval(source); const report = await window.axe.run(document, { runOnly:['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }); return report.violations.map(v => `${v.id}: ${v.nodes.length} node(s)`) }, axeSource)
    check('axe-core finds no WCAG 2.1 A/AA issues during the walkthrough', violations.length === 0, violations.join('; '))
    await page.click('button:has-text("Explore freely")'); await page.waitForTimeout(700)
    check('“Explore freely” leaves the walkthrough and restores the explore view', (await page.$$('.sim-story')).length === 0 && await page.isVisible('.sim-legend') && (await labelShown(page, 'Substation')) && (await labelShown(page, 'Battery storage')))
    check('focus returns to “See GridSight in Action”', await page.evaluate(() => document.activeElement?.classList.contains('sim-story-cta')))
    check('walkthrough makes no network requests', interactionRequests === 0, `${interactionRequests} request(s)`)
    check('walkthrough: no runtime errors', page.errors.length === 0, page.errors.join(' | '))
    await page.close()

    const calm = await openSimulation({ width:1280, height:800 }, { reducedMotion:'reduce' })
    await calm.click('button.sim-story-cta'); await calm.waitForSelector('.sim-story')
    check('reduced motion: walkthrough says it changes in steps without animation', await calm.isVisible('.sim-story-motion'))
    check('reduced motion: no runtime errors', calm.errors.length === 0, calm.errors.join(' | '))
    await calm.close()

    const phone = await openSimulation({ width:390, height:844 }, { isMobile:true, hasTouch:true, deviceScaleFactor:2 })
    await phone.click('button.sim-story-cta'); await phone.waitForSelector('.sim-story'); await phone.waitForTimeout(400)
    const fits = await phone.evaluate(() => { const card = document.querySelector('.sim-story').getBoundingClientRect(), stage = document.querySelector('.sim-stage').getBoundingClientRect(); return { inside:card.x >= stage.x && card.right <= stage.right + .5 && card.bottom <= stage.bottom + .5, overflow:document.documentElement.scrollWidth - innerWidth, room:card.y - stage.y } })
    const targets = await phone.$$eval('.sim-story-bar button', buttons => buttons.every(b => { const r = b.getBoundingClientRect(); return r.width >= 24 && r.height >= 24 }))
    check('phone: walkthrough card fits inside the scene, leaves room above, no overflow', fits.inside && fits.overflow <= 0 && fits.room > 250, JSON.stringify(fits))
    check('phone: walkthrough controls are touch-sized', targets)
    check('phone: walkthrough has no runtime errors', phone.errors.length === 0, phone.errors.join(' | '))
    await phone.close()
  }

  // ── Download 3D Presentation (video export) ──────────────────────────────────────
  // Quick checks only: the full-length recording and its file are verified by e2e/export.e2e.mjs (npm run test:export).
  {
    console.log('\n# Download 3D Presentation')
    const page = await open({ width:1440, height:900 })
    await page.click('header a.sim-link'); await page.waitForSelector('canvas.sim-canvas', { timeout:20000 }); await page.waitForTimeout(600)
    check('header offers “Download 3D Presentation”', await page.isVisible('header button.sim-export-cta:has-text("Download 3D Presentation")'))
    await page.click('header button.sim-export-cta')
    await page.waitForSelector('.sim-export-dialog[role=dialog]')
    const dialog = await page.$eval('.sim-export-dialog', el => ({ text:el.innerText, formats:[...el.querySelectorAll('select option')].map(o => o.textContent), modal:el.getAttribute('aria-modal') }))
    check('export dialog explains what is recorded and offers recordable formats (WebM VP9 first)', dialog.modal === 'true' && dialog.text.includes('Gitugu Mini-Grid') && dialog.text.includes('300 kW') && dialog.formats[0] === 'WebM (VP9 + Opus)' && /About \d+ min/.test(dialog.text), JSON.stringify(dialog.formats))
    const axeDialog = await page.evaluate(async source => { if (!window.axe) eval(source); const report = await window.axe.run(document.querySelector('.sim-export-dialog'), { runOnly:['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }); return report.violations.map(v => `${v.id}: ${v.nodes.length} node(s)`) }, axeSource)
    check('axe-core finds no WCAG 2.1 A/AA issues in the export dialog', axeDialog.length === 0, axeDialog.join('; '))
    const [vttDownload] = await Promise.all([page.waitForEvent('download'), page.click('.sim-export-dialog button:has-text("Captions only (.vtt)")')])
    const vtt = readFileSync(await vttDownload.path(), 'utf8')
    check('captions download is WebVTT for the walkthrough, named for the site and load', /^GridSight-AI-3D-Product-Demo_Gitugu_300kW_\d{4}-\d\d-\d\d\.vtt$/.test(vttDownload.suggestedFilename()) && vtt.startsWith('WEBVTT') && vtt.includes('This story begins with a community') && (vtt.match(/ --> /g) ?? []).length > 40, vttDownload.suggestedFilename())
    // Start a 720p recording, watch it run, then cancel.
    await page.check('.sim-export-dialog input[name=sim-export-size] >> nth=1')
    let downloads = 0
    page.on('download', () => { downloads++ })
    // The title card lasts 4 s of the recording, so log every phase the studio shows rather than sampling one moment.
    await page.evaluate(() => { window.__phases = []; new MutationObserver(() => { const text = document.querySelector('.sim-export-where b')?.textContent; if (text && text !== 'Getting ready' && window.__phases.at(-1) !== text) window.__phases.push(text) }).observe(document.body, { subtree:true, childList:true, characterData:true }) })
    await page.click('.sim-export-dialog button:has-text("Start recording")')
    await page.waitForSelector('.sim-export-studio h2:has-text("Recording 3D Presentation")', { timeout:20000 })
    const studio = await page.$eval('.sim-export-studio', el => ({ canvas:el.querySelector('canvas.sim-export-preview') ? [el.querySelector('canvas').width, el.querySelector('canvas').height] : null, phases:window.__phases.slice() }))
    check('recording studio previews the 1280×720 frame being recorded, starting with the title card', studio.canvas?.join('×') === '1280×720' && studio.phases[0] === 'Title card', JSON.stringify(studio))
    const stage = await page.$eval('.sim-stage', el => ({ recording:el.classList.contains('is-recording'), w:el.clientWidth, h:el.clientHeight, canvas:[el.querySelector('canvas.sim-canvas').width, el.querySelector('canvas.sim-canvas').height] }))
    check('the existing 3D scene renders at a fixed 16:9 size for the recording (no distortion)', stage.recording && stage.w === 896 && stage.h === 504 && stage.canvas.join('×') === '1280×720', JSON.stringify(stage))
    const v0 = await page.$eval('.sim-export-bar', el => +el.getAttribute('aria-valuenow'))
    await page.waitForFunction(() => window.__phases.includes('Scene 1 of 7: Meet the community'), null, { timeout:15000 }).catch(() => {})
    const running = await page.$eval('.sim-export-studio', el => ({ phases:window.__phases.slice(), where:el.querySelector('.sim-export-where').innerText, value:+el.querySelector('.sim-export-bar').getAttribute('aria-valuenow') }))
    check('recording moves from the title card into scene 1, with progress and time remaining', running.phases[0] === 'Title card' && running.phases[1] === 'Scene 1 of 7: Meet the community' && /left of \d+ min/.test(running.where) && running.value >= v0, JSON.stringify(running))
    const preview = await page.$eval('canvas.sim-export-preview', canvas => { const ctx = document.createElement('canvas').getContext('2d'); ctx.canvas.width = 64; ctx.canvas.height = 36; ctx.drawImage(canvas, 0, 0, 64, 36); const d = ctx.getImageData(0, 0, 64, 36).data; let lit = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 120) lit++; return lit })
    check('recorded frames contain the rendered scene (not a blank canvas)', preview > 200, `${preview} lit samples`)
    await page.click('.sim-export-studio button:has-text("Cancel")')
    await page.waitForSelector('.sim-export-dialog', { timeout:10000 })
    check('cancel stops the recording, saves nothing and says so', downloads === 0 && (await page.$eval('.sim-export-dialog', el => el.innerText)).includes('Recording cancelled. Nothing was saved.'))
    check('after cancelling, the scene returns to the page layout', await page.$eval('.sim-stage', el => !el.classList.contains('is-recording') && el.clientWidth !== 896))
    await page.keyboard.press('Escape')
    check('Escape closes the export dialog', (await page.$$('.sim-export-dialog')).length === 0)
    check('export: no runtime errors', page.errors.length === 0, page.errors.join(' | '))
    await page.close()

    const phone = await open({ width:390, height:844 }, { isMobile:true, hasTouch:true, deviceScaleFactor:2 })
    await phone.click('header a.sim-link'); await phone.waitForSelector('canvas.sim-canvas', { timeout:20000 })
    const cta = await phone.$eval('header button.sim-export-cta', el => { const r = el.getBoundingClientRect(); return { label:el.getAttribute('aria-label'), w:r.width, h:r.height, inside:r.right <= innerWidth } })
    check('phone: the download button keeps its accessible name and fits on screen', cta.label === 'Download 3D Presentation' && cta.w >= 24 && cta.h >= 24 && cta.inside, JSON.stringify(cta))
    await phone.close()
  }

  const unexpected =[...externalHosts].filter(host => !/(^|\.)tile\.opentopomap\.org$|^fonts\.(googleapis|gstatic)\.com$/.test(host))
  check('only map tiles and web fonts are requested from outside (no AI or other services)', unexpected.length === 0, unexpected.join(', '))
} finally {
  await browser.close()
  await server.close()
}

const failed = results.filter(result => !result.ok)
console.log(`\n${results.length - failed.length}/${results.length} browser checks passed`)
process.exit(failed.length ? 1 : 0)
