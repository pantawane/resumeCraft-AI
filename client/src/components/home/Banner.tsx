import { FileCheck2 } from 'lucide-react'
import { Link } from 'react-router-dom'

export function Brand() {
  return <Link className="public-brand" to="/"><FileCheck2 aria-hidden />ResumeCraft <span>AI</span></Link>
}

export default function Banner() {
  return <header className="rc-between"><Brand /><Link className="rc-button" to="/app?state=login">Log in</Link></header>
}
