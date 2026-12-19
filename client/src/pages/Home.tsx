import Banner from '../components/home/Banner'
import Hero from '../components/home/Hero'
import Features from '../components/home/Features'
import Footer from '../components/home/Footer'
import '../public.css'

export default function Home() {
  return <div className="rc-shell public-site">
    <div className="public-wrap"><Banner /><main><Hero /><Features /></main><Footer /></div>
  </div>
}
