import { useState } from 'react'
import { MessageSquareText, Send, X } from 'lucide-react'
import { answerConsultantQuery } from '../lib/consultant'
import type { FleetAllocation } from '../lib/allocation'
import type { SiteResult, Weights } from '../types/site'

interface Props { selectedSite:SiteResult|undefined; rankedSites:SiteResult[]; weights:Weights; totalClusterLoadKw:number; maxAllocationPct:number; fleet:FleetAllocation }
interface Message { role:'user'|'bot'; text:string }

const PRESETS=['Why this site?','Data & EPRA rules?','Community ROI?','How is load split?']
const GREETING:Message={role:'bot',text:'I am the local Consultant Copilot. Ask about the selected site, data rules, licensing, community ROI or how the fleet load is split.'}

/** Local, deterministic consultant chat. Makes no external calls. */
export default function ConsultantChat(props:Props) {
  const [open,setOpen]=useState(false)
  const [messages,setMessages]=useState<Message[]>([GREETING])
  const [draft,setDraft]=useState('')

  const ask=(query:string)=>{
    const text=query.trim()
    if (!text) return
    const answer=answerConsultantQuery(text,props.selectedSite,props.rankedSites,props.weights,props.totalClusterLoadKw,props.maxAllocationPct,props.fleet)
    setMessages(current=>[...current,{role:'user',text},{role:'bot',text:answer}])
    setDraft('')
  }

  if (!open) return <button className="consult-toggle" onClick={()=>setOpen(true)}><MessageSquareText size={16}/> Ask Consultant Copilot</button>

  return <div className="consult-card" role="dialog" aria-label="Consultant Copilot">
    <div className="consult-head"><b><MessageSquareText size={15}/> Consultant Copilot</b><button className="icon-btn" aria-label="Close consultant" onClick={()=>setOpen(false)}><X size={15}/></button></div>
    <div className="consult-log">{messages.map((message,i)=><div key={i} className={'bubble '+message.role}>{message.text}</div>)}</div>
    <div className="chips">{PRESETS.map(preset=><button key={preset} className="chip" onClick={()=>ask(preset)}>{preset}</button>)}</div>
    <form className="consult-input" onSubmit={event=>{event.preventDefault();ask(draft)}}>
      <input aria-label="Ask the consultant" placeholder="Ask about this site…" value={draft} onChange={event=>setDraft(event.target.value)}/>
      <button className="icon-btn" type="submit" aria-label="Send"><Send size={15}/></button>
    </form>
  </div>
}
