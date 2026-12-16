// Tiny store for the walkthrough clock. The 3D scene advances time every frame and reports it here a few times a
// second; only the story overlay subscribes, so the rest of the page doesn't re-render while the story plays.
export interface StoryTime { index:number; t:number }
export interface StoryClock { get():StoryTime; set(next:StoryTime):void; subscribe(listener:() => void):() => void }

export function createStoryClock():StoryClock {
  let value:StoryTime = { index:0, t:0 }
  const listeners = new Set<() => void>()
  return {
    get:() => value,
    set:next => { if (next.index === value.index && Math.abs(next.t - value.t) < .05) return; value = next; listeners.forEach(listener => listener()) },
    subscribe:listener => { listeners.add(listener); return () => { listeners.delete(listener) } }
  }
}
