import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function Hero() {
  return <section className="public-hero">
    <div>
      <small>TECHNICAL RESUMES</small>
      <h1>Show the work that fits <em>the role.</em></h1>
      <p>Compare your resumes against a job description. Review each suggestion against your own projects and experience before you export.</p>
      <Link className="rc-button primary" to="/app?state=register">Get started <ArrowRight aria-hidden /></Link>
    </div>
    <aside className="rc-panel" aria-label="Example match report">
      <div className="rc-between"><strong>Frontend engineer</strong><small>EXAMPLE</small></div>
      <div className="public-score"><b>82</b>/100</div>
      <p>Estimated match · Sample resume</p>
      <hr />
      <strong>React · Project evidence</strong>
      <p>Built keyboard navigation and accessible event forms for a React calendar.</p>
      <span className="rc-link"><CheckCircle2 size={16} aria-hidden /> Verified in Master Profile</span>
    </aside>
  </section>
}
