// Subtitles for the walkthrough's narration, timed by the story clock (so they work with the sound off). Positioned
// just above the story card, whose height changes from beat to beat.
import { useEffect, useState } from 'react'
import type { SimulationModel } from '../model'
import type { StoryClock } from '../story/clock'
import type { StoryPlan } from '../story/script'
import { useCaption } from './useStoryAudio'

interface Props { plan:StoryPlan; model:SimulationModel; clock:StoryClock; index:number }

export default function StoryCaptions({ plan, model, clock, index }:Props) {
  const text = useCaption(plan, model, clock, index)
  const [bottom, setBottom] = useState<number | null>(null)
  useEffect(() => {
    const card = document.querySelector<HTMLElement>('.sim-story')
    if (!card || typeof ResizeObserver === 'undefined') return
    const update = () => setBottom(card.offsetHeight + 18)
    const observer = new ResizeObserver(update); observer.observe(card); update()
    return () => observer.disconnect()
  }, [])
  // aria-hidden: screen readers already get the walkthrough's caption and narration text from the story card.
  return <div className="sim-captions" style={bottom !== null ? { bottom } : undefined} aria-hidden="true" data-empty={!text || undefined}>
    {text && <p>{text}</p>}
  </div>
}
