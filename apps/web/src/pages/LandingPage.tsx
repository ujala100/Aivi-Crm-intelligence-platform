import { ArrowDown, ArrowUpRight, CalendarClock, ChartNoAxesCombined, PhoneCall, Plus, CheckCircle2 } from 'lucide-react'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router'
import './story.css'

// Keep the landing ribbon on the compositor, independent of CRM animation timing.
function LandingRibbon() {
  return <div className="glass-ribbon" aria-hidden="true">
    {Array.from({length:66},(_,i)=>{
      const u = i / 65
      return <i key={i} style={{
        left:100*u+'%',
        transform:'translate(-50%, -50%) rotateY(-31deg) rotateX('+(415*u-28)+'deg)',
        animationDelay:'0s, '+(-22.62*(1.6*u+.75))+'s, 0s',
      }}/>
    })}
  </div>
}


const benefits = [
  {icon: PhoneCall,title:'Start with the next call',copy:'See overdue callbacks first. Read the last conversation, log the outcome and set a follow-up while the details are fresh.'},
  {icon: CalendarClock,title:'Turn interest into a demo',copy:'Book a walkthrough from the lead record. Check the team calendar, then capture the outcome and the next step.'},
  {icon: ChartNoAxesCombined,title:'See what’s close to signing',copy:'Follow deals across seven open stages. Compare pipeline value with signed agreements and your monthly target.'},
]
const questions = [
  ['Where should I start each morning?', 'Open Today for your call queue, visits and next meeting. Focus on three callbacks at a time or work through the full list.'],
  ['Can I switch between teams?', 'Select RevenueOS in the top bar to choose another workspace. Campus OS and Hack My Website have separate leads, plans and call histories.'],
  ['What happens to closed deals?', 'Pipeline keeps the board focused on open opportunities. Select Won & lost to review closed deals, or All deals to see every stage.'],
  ['Can I try Revenue OS without an account?', 'Yes. Choose a workspace to explore sample records. Demo changes are local, so use sample information only.'],
]

const chapters = [
  {
    title:'One call.', emphasis:'A clear next step.',
    intro:'Mira from Westbridge College wants to see how Campus OS handles admissions. Follow her enquiry from the first conversation to the team calendar.',
    steps:[
      ['Log the call','Monday · 9:15 AM','Mira wants the registrar to join. Save that detail on the college record before moving to the next call.'],
      ['Set a callback','Tuesday · 10:00 AM','Westbridge appears in Today with yesterday’s notes. Call Mira to confirm when the registrar is free.'],
      ['Book the demo','Thursday · 2:00 PM','Both can attend on Thursday. Reserve the slot in the team calendar and add admissions to the agenda.'],
    ],
  },
  {
    title:'After the demo.', emphasis:'On to signature.',
    intro:'The registrar likes the admissions workflow. Now the finance team needs a proposal. Keep the handoff and the final decision on the same record.',
    steps:[
      ['Record the outcome','Thursday · 3:00 PM','Mira confirms the student count. Add it to the demo notes so the team can prepare an accurate quote.'],
      ['Follow up on the proposal','Friday · 11:30 AM','Finance approves the quote. Move the deal into negotiation and set a reminder to check on the MOU next week.'],
      ['Mark the deal won','Next Monday · 4:00 PM','The signed MOU arrives. Close Westbridge as won and review the agreement in Deals & MOU.'],
    ],
  },
]

function DealStory({index}:{index:number}) {
  const chapter = chapters[index]!
  const [current,setCurrent] = useState(0)
  const reduced = useReducedMotion()
  const [label,time,note] = chapter.steps[current]!
  const Icon = index ? (current===2 ? CheckCircle2 : ChartNoAxesCombined) : (current ? CalendarClock : PhoneCall)
  return <section className="deal-story" id={index?'agreement':'walkthrough'}>
    <div>
      <small>Sample journey · 0{index+1} / 02</small>
      <h2>{chapter.title}<br/><em>{chapter.emphasis}</em></h2>
      <p>{chapter.intro}</p>
    </div>
    <motion.article initial={reduced?false:{rotateY:index?16:-16,y:45,opacity:0}}
      whileInView={{rotateY:0,y:0,opacity:1}} viewport={{amount:.2,once:true}} transition={{duration:.72,ease:[.2,.78,.23,1]}}>
      <small>Campus OS · Westbridge College</small>
      <div className="deal-steps">
        {chapter.steps.map(([title],i)=><button key={title} aria-pressed={i===current} onClick={()=>setCurrent(i)}>
          <span>0{i+1}</span>{title}
        </button>)}
      </div>
      <div aria-live="polite">
        <motion.div key={current} initial={reduced?false:{rotateX:-12,y:10,opacity:0}} animate={{rotateX:0,y:0,opacity:1}}>
          <Icon/><h3>{label}</h3><small>{time}</small><p>{note}</p>
        </motion.div>
      </div>
      <a href={index?'#workspaces':'#agreement'}>{index?'Choose a workspace':'See what happens next'} <ArrowDown size={16}/></a>
    </motion.article>
  </section>
}

export function LandingPage() {
  const {scrollYProgress} = useScroll()
  const reduced = useReducedMotion()
  const y = useTransform(scrollYProgress,[0,.32,.65,1],['43vh','104vh','64vh','-6vh'])
  const rotate = useTransform(scrollYProgress,[0,.32,.65,1],[23,9,-18,12])
  const scale = useTransform(scrollYProgress,[0,.32,.65,1],[1,1.38,1.08,1.4])
  return <div className="revenue-site">
    <header className="site-nav">
      <a href="#home" className="site-brand"><img src="/favicon.svg" width="26" height="26" alt="" className="inline-block align-middle shrink-0"/>Revenue OS</a>
      <nav>{['Benefits','Walkthrough','Workspaces','FAQ'].map(t=><a key={t} href={'#'+t.toLowerCase()}>{t}</a>)}</nav>
      <Link className="site-button" to="/login">Sign in <ArrowUpRight size={16}/></Link>
    </header>
    <motion.div className="ribbon-track" style={reduced?{y:'43vh',rotate:23}:{y,rotate,scale}}><LandingRibbon/></motion.div>
    <section id="home">
      <p className="hero-note">One CRM for calls, demos and deals.<br/>From first contact to signed agreement.</p>
      <h1>Give every deal<br/>a <em>next step.</em></h1>
      <a className="site-scroll" href="#benefits">Scroll to explore <ArrowDown size={17}/></a>
    </section>
    <section id="benefits">
      <h2>One day in<br/><em>Revenue OS.</em></h2>
      <div className="benefit-grid">{benefits.map(({icon:Icon,title,copy},i)=>
        <motion.article key={title} initial={!reduced&&{opacity:0,y:26,rotateX:9,scale:.97}} whileInView={{opacity:1,y:0,rotateX:0,scale:1}} transition={{duration:.68,delay:i*.08,ease:[.2,.78,.23,1]}} viewport={{amount:.22,once:true}}>
          <Icon/><h3>{title}</h3><p>{copy}</p>
        </motion.article>)}</div>
    </section>
    <DealStory index={0}/>
    <DealStory index={1}/>
    <section id="workspaces">
      <h2>Two teams.<br/><em>Two workspaces.</em></h2>
      <div className="space-grid">{['Campus OS','Hack My Website'].map((name,i)=>
        <motion.div key={name} initial={!reduced&&{opacity:0,y:34}} whileInView={{opacity:1,y:0}} viewport={{once:true}} transition={{duration:.7,delay:i*.1,ease:[.2,.78,.23,1]}}>
          <Link to={'/login?team='+(i?'security':'campus')}>
            <img src={i?'/security-glass.svg':'/campus-glass.svg'} alt=""/>
            <span><strong>{name} <ArrowUpRight/></strong>{i?'Track audit opportunities, scope discussions and service agreements.':'Manage college outreach, student counts, demos and MOUs.'}</span>
          </Link>
        </motion.div>)}</div>
    </section>
    <section id="faq">
      <h2>Still have<br/><em>questions?</em></h2>
      <div>{questions.map(([q,a])=><details key={q}><summary>{q}<Plus size={19}/></summary><p>{a}</p></details>)}</div>
      <footer><a className="site-brand" href="#home"><img src="/favicon.svg" width="26" height="26" alt="" className="inline-block align-middle shrink-0"/>Revenue OS</a><Link className="site-button" to="/login">Open your workspace <ArrowUpRight size={16}/></Link></footer>
    </section>
  </div>
}


