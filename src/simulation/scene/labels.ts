import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'

export interface SceneLabel { object:CSS2DObject; setText(title:string, detail?:string, tone?:'dataset' | 'illustrative' | 'warn' | 'plain'):void }

/** Small HTML label pinned to a 3D point. Decorative for screen readers: the panels carry the same facts. */
export function sceneLabel(title:string, detail = '', tone:'dataset' | 'illustrative' | 'warn' | 'plain' = 'plain'):SceneLabel {
  const element = document.createElement('div')
  element.className = 'sim-label'
  element.setAttribute('aria-hidden', 'true')
  const heading = document.createElement('b'), sub = document.createElement('span')
  element.append(heading, sub)
  const object = new CSS2DObject(element)
  object.center.set(.5, 1)
  const setText = (nextTitle:string, nextDetail = '', nextTone:typeof tone = 'plain') => {
    heading.textContent = nextTitle; sub.textContent = nextDetail; sub.hidden = !nextDetail
    element.dataset.tone = nextTone
  }
  setText(title, detail, tone)
  return { object, setText }
}
