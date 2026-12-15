import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Droplets, Mountain, Sun, type LucideIcon } from 'lucide-react'
import LogoMark from '../components/LogoMark'

const proofs: [string, string, string][] = [
  ['533 kW+', 'Gitugu Proof Model', 'Hydrobox + Gridless precedent, Murang\'a'],
  ['Sovereign', 'Local Inference', 'Restricted cross-border data kept in Kenya'],
  ['0ms', 'Spatial Decision Engine', 'Topography, neglect & hourly load matching'],
]

interface Photo { title:string; caption:string; icon:LucideIcon; src?:string; credit?:string }
// Wikimedia Commons files, verified to exist (CC BY-SA 4.0). The hydro card has no verified image, so it uses the fallback.
const photos: Photo[] = [
  { title:"Small Hydro & Mini-Grids (Murang'a / Mt. Kenya Highlands)", caption:"Highland run-of-river hydro & solar mini-grids (modeled on Hydrobox + Gridless at Gitugu, Murang'a).", icon:Droplets,
    src:'https://commons.wikimedia.org/wiki/Special:FilePath/Upper_Tana_Reservoirs.png?width=800', credit:'Photo: Wikimedia Commons, public domain (Upper Tana hydro reservoirs)' },
  { title:'Geothermal & Rift Valley Clean Baseload (Olkaria / Naivasha)', caption:'Olkaria geothermal corridor: 100% clean baseload with cool highland ambient air.', icon:Mountain,
    src:'https://commons.wikimedia.org/wiki/Special:FilePath/Olkaria_V_Geothermal_Power_Station.jpg?width=800', credit:'Photo: Wikimedia Commons, CC BY-SA 4.0' },
  { title:'Distributed Solar Mini-Grids (Off-Grid Counties)', caption:'Off-grid solar mini-grids turning midday surplus into sovereign compute and community power.', icon:Sun,
    src:'https://commons.wikimedia.org/wiki/Special:FilePath/3.6_Kw_Solar_System_Installation_In_Kenya.jpg?width=800', credit:'Photo: Wikimedia Commons, CC BY-SA 4.0' },
]

const buyers: [string, string][] = [
  ['1. Local AI Deployers (Banks, Insurers, Hospitals)', 'Pay for sovereign, low-latency inference compute inside Kenya where regulated personal data is restricted from crossing borders.'],
  ['2. Small Renewable Producers (e.g., Hydrobox)', 'Monetize stranded off-peak hydro and solar kilowatts through predictable anchor-tenant power purchase agreements (PPAs).'],
  ['3. Infrastructure Investors & GridSight SaaS', 'View distributed compute as the next real-estate asset class; GridSight earns B2B site-assessment & matchmaking fees while lowering last-mile connection costs for unserved communities.'],
]

function PhotoCard({title,caption,icon:Icon,src,credit}:Photo) {
  const [failed,setFailed]=useState(!src)
  return <figure className="photo-card">
    {failed
      ? <div className="photo photo-fallback" role="img" aria-label={title}><Icon size={40}/></div>
      : <img className="photo" src={src} alt={title} loading="lazy" onError={()=>setFailed(true)}/>}
    <figcaption><b>{title}</b><span>{caption}</span>{credit&&!failed&&<small>{credit}</small>}</figcaption>
  </figure>
}

export default function Landing() {
  const navigate = useNavigate()
  return <main className="landing">
    <header className="landing-bar">
      <div className="brand"><LogoMark/><span className="wordmark">GridSight <em>AI</em></span></div>
      <span className="badge">Norrsken Nairobi Fixathon • Energy Track</span>
    </header>

    <section className="hero">
      <h1 className="headline">Turning Stranded Clean Energy into Sovereign AI Compute.</h1>
      <p className="sub">GridSight AI matches Kenya's off-peak small hydro and solar mini-grids with local AI inference data centres—keeping regulated data domestic while lowering last-mile electrification costs for underserved communities.</p>
      <div className="proof">
        {proofs.map(([value, label, caption]) => <div className="proof-card" key={label}>
          <b className="tnum">{value}</b><span>{label}</span><small>{caption}</small>
        </div>)}
      </div>
      <button className="cta" onClick={() => navigate('/site-check')}>Launch Spatial Matchmaker →</button>
    </section>

    <section className="page-section" id="why">
      <h2 className="section-title">Why this works</h2>
      <p className="section-sub">Proof in Kenya</p>
      <div className="photo-grid">{photos.map(photo => <PhotoCard key={photo.title} {...photo}/>)}</div>
    </section>

    <section className="page-section border-t">
      <h2 className="section-title">Who Pays &amp; The Business Model</h2>
      <div className="biz-grid">{buyers.map(([title,body]) => <article className="biz-card" key={title}><h3>{title}</h3><p>{body}</p></article>)}</div>
      <div className="callout">AI doesn't just consume power—used as a flexible anchor load, sovereign AI compute finances rural electrification and unlocks Africa's stranded renewable energy.</div>
    </section>
  </main>
}
