import { useNavigate } from 'react-router-dom'
import LogoMark from '../components/LogoMark'

const proofs: [string, string, string][] = [
  ['533 kW+', 'Gitugu Proof Model', 'Hydrobox + Gridless precedent, Murang\'a'],
  ['Sovereign', 'Local Inference', 'Restricted cross-border data kept in Kenya'],
  ['0ms', 'Spatial Decision Engine', 'Topography, neglect & hourly load matching'],
]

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
  </main>
}
