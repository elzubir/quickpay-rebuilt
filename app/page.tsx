"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Rocket, Activity, Check, CheckCircle2, ChevronRight, CircleDollarSign, Fingerprint, Layers3, LockKeyhole, QrCode, ScanLine, ShieldCheck, Sparkles, Users, WalletCards, Zap } from "lucide-react";

function MotionField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let frame = 0;
    let width = 0, height = 0, particles: {x:number;y:number;vx:number;vy:number;r:number}[] = [];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width; height = rect.height;
      canvas.width = Math.round(width*dpr); canvas.height = Math.round(height*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      particles = Array.from({length:Math.min(68,Math.floor(width/14))},()=>({x:Math.random()*width,y:Math.random()*height,vx:(Math.random()-.5)*.24,vy:(Math.random()-.5)*.24,r:Math.random()*1.5+.5}));
    };
    resize();
    const draw = () => {
      ctx.clearRect(0,0,width,height);
      for(let i=0;i<particles.length;i++){
        const p=particles[i]; p.x+=p.vx; p.y+=p.vy;
        if(p.x<0||p.x>width)p.vx*=-1;if(p.y<0||p.y>height)p.vy*=-1;
        ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fillStyle="rgba(179,166,255,.7)";ctx.fill();
        for(let j=i+1;j<particles.length;j++){const q=particles[j],dx=p.x-q.x,dy=p.y-q.y,d=Math.hypot(dx,dy);if(d<112){ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.strokeStyle=`rgba(157,139,255,${(1-d/112)*.16})`;ctx.lineWidth=.7;ctx.stroke();}}
      }
      if(!reduced) frame=requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener("resize",resize);
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener("resize",resize);};
  },[]);
  return <canvas ref={canvasRef} className="qp-motion-field" aria-hidden="true"/>;
}

export default function Home() {
  const heroRef=useRef<HTMLElement>(null);
  const cardRef=useRef<HTMLDivElement>(null);
  const [amount,setAmount]=useState("24.50");
  const [step,setStep]=useState(0);
  const [launching,setLaunching]=useState(false);
  const [reactorState,setReactorState]=useState(0);
  const runReactor=()=>{setReactorState(1);window.setTimeout(()=>setReactorState(2),1150);};
  useEffect(()=>{
    const nodes=Array.from(document.querySelectorAll<HTMLElement>(".qp-reveal"));
    const observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add("is-visible");observer.unobserve(e.target);}}),{threshold:.12});
    nodes.forEach(n=>observer.observe(n));
    const launch=(event:MouseEvent)=>{
      const target=(event.target as HTMLElement).closest<HTMLAnchorElement>("a.qp-rocket-launch");
      if(!target)return;
      const href=target.href;
      if(!href||new URL(href).origin!==window.location.origin)return;
      event.preventDefault();setLaunching(true);window.setTimeout(()=>{window.location.href=href;},1450);
    };
    document.addEventListener("click",launch);
    const onMove=(event:MouseEvent)=>{
      const rect=heroRef.current?.getBoundingClientRect(); if(!rect||!cardRef.current)return;
      const x=(event.clientX-rect.left)/rect.width-.5, y=(event.clientY-rect.top)/rect.height-.5;
      cardRef.current.style.setProperty("--tilt-x",String(-y*7)+"deg");
      cardRef.current.style.setProperty("--tilt-y",String(x*9)+"deg");
      cardRef.current.style.setProperty("--pointer-x",String(event.clientX-rect.left)+"px");
      cardRef.current.style.setProperty("--pointer-y",String(event.clientY-rect.top)+"px");
    };
    const onLeave=()=>{if(cardRef.current){cardRef.current.style.setProperty("--tilt-x","0deg");cardRef.current.style.setProperty("--tilt-y","0deg");}};
    heroRef.current?.addEventListener("mousemove",onMove);heroRef.current?.addEventListener("mouseleave",onLeave);
    return()=>{observer.disconnect();document.removeEventListener("click",launch);heroRef.current?.removeEventListener("mousemove",onMove);heroRef.current?.removeEventListener("mouseleave",onLeave);};
  },[]);
  const nextStep=()=>setStep(v=>(v+1)%3);
  return (
    <main className="qp-overview qp-experience">
      {launching&&<div className="qp-launch-screen" role="status" aria-live="polite"><div className="qp-launch-stars"/><div className="qp-launch-track"><div className="qp-launch-rocket"><Rocket size={58} strokeWidth={1.4}/><i/><i/><i/></div></div><div className="qp-launch-copy"><span>QUICKPAY / WORKSPACE ENGINE</span><strong>Taking you somewhere<br/><em>better.</em></strong><small>Preparing your business workspace <b>•••</b></small><div className="qp-launch-progress"><i/></div></div></div>}
      <nav className="qp-overview-nav qp-nav-dark">
        <a className="qp-overview-brand" href="/"><span><Rocket size={19}/></span> quickpay<span className="qp-overview-dot">.</span></a>
        <div className="qp-overview-links"><a href="#experience">Experience</a><a href="#difference">Why QuickPay</a><a href="#how-it-works">How it works</a><a href="#about">Our story</a></div>
        <div className="qp-overview-actions"><a className="qp-overview-login" href="/business?mode=login">Log in</a><a className="qp-overview-signup qp-rocket-launch" href="/business?mode=signup">Get started <ArrowUpRight size={15}/></a></div>
      </nav>

      <section className="qp-cinematic-hero" ref={heroRef}>
        <MotionField/>
        <div className="qp-hero-gridlines" aria-hidden="true"/>
        <div className="qp-hero-copy">
          <span className="qp-live-pill"><i/> A smarter way to move money</span>
          <h1>Payments,<br/><span>without the</span><br/><em>friction.</em></h1>
          <p>From the first scan to the final confirmation, QuickPay makes paying feel effortless — and gives businesses the tools to stay in control.</p>
          <div className="qp-hero-actions"><a className="qp-hero-cta qp-rocket-launch" href="/business?mode=signup">Build your workspace <ArrowUpRight size={17}/></a><a className="qp-hero-textlink" href="#experience">Explore the experience <ArrowDown size={15}/></a></div>
          <div className="qp-hero-proof"><span><ShieldCheck size={15}/> Secure provider checkout</span><span><Activity size={15}/> Clear payment activity</span><a className="qp-proof-portal qp-rocket-launch" href="/business?mode=login"><Rocket size={14}/> Launch business portal <ArrowUpRight size={12}/></a></div>
        </div>
        <div className="qp-hero-stage">
          <div className="qp-stage-orbit qp-orbit-one"/><div className="qp-stage-orbit qp-orbit-two"/>
          <div className="qp-stage-label qp-stage-label-a"><span className="qp-stage-pulse"/> LIVE PAYMENT FLOW</div>
          <div className="qp-stage-card" ref={cardRef}>
            <div className="qp-stage-card-top"><span className="qp-stage-brand"><span><QrCode size={16}/></span> quickpay</span><span className="qp-stage-secure"><LockKeyhole size={12}/> ENCRYPTED CHECKOUT</span></div>
            <div className="qp-stage-merchant"><span className="qp-merchant-icon"><WalletCards size={21}/></span><div><strong>Everyday Goods</strong><small>Payment request · #QP-2048</small></div><span className="qp-merchant-dots">•••</span></div>
            <div className="qp-stage-price"><small>AMOUNT TO PAY</small><strong>£{amount}</strong><span>GBP <b>·</b> One-time payment</span></div>
            <div className="qp-stage-scan">
              <div className="qp-fake-qr" aria-label="Decorative QR code illustration"><span/><span/><span/><i/><i/><i/><b/><b/><b/><em/><em/><em/></div>
              <div><strong>Scan. Pay. Done.</strong><small>A simple checkout,<br/>right on your phone.</small><span className="qp-scan-line"/></div>
            </div>
            <div className="qp-stage-footer"><span><ShieldCheck size={14}/> Protected checkout</span><span className="qp-stage-powered">POWERED BY STRIPE</span></div>
          </div>
          <div className="qp-float-chip qp-chip-top"><span><Check size={13}/></span><div><strong>Payment confirmed</strong><small>Just now · Example</small></div></div>
          <div className="qp-float-chip qp-chip-bottom"><span><Zap size={15}/></span><div><strong>One smooth flow</strong><small>Scan to confirmation</small></div></div>
          <div className="qp-stage-coordinate">QP / 001 — PAYMENT EXPERIENCE</div>
        </div>
        <a href="#experience" className="qp-scroll-cue"><span/> SCROLL TO EXPLORE <ArrowDown size={13}/></a>
      </section>

      <section className="qp-marquee-band" aria-label="QuickPay principles"><div className="qp-marquee-track"><span>PAYMENTS THAT FLOW <b>✳</b> BUSINESS IN CONTROL <b>✳</b> SIMPLE BY DESIGN <b>✳</b> PAYMENTS THAT FLOW <b>✳</b> BUSINESS IN CONTROL <b>✳</b> SIMPLE BY DESIGN <b>✳</b></span></div></section>


      <section className="qp-reactor-section" aria-labelledby="qp-reactor-title">
        <div className="qp-reactor-copy"><span className="qp-reactor-kicker"><i/> INTERACTIVE PAYMENT LAB / 001</span><h2 id="qp-reactor-title">Don't just read<br/>about payments.<br/><em>Move one.</em></h2><p>Pick up the payment token and drop it into the QuickPay scan field. Watch the journey happen.</p><div className="qp-reactor-instructions"><span>01 <b>GRAB</b></span><span>02 <b>DROP</b></span><span>03 <b>CONFIRM</b></span></div></div>
        <div className="qp-reactor-machine">
          <div className="qp-reactor-topline"><span>QP / REACTOR CORE</span><span className="qp-reactor-online"><i/> SYSTEM ONLINE</span></div>
          <div className="qp-reactor-orbit reactor-orbit-a"/><div className="qp-reactor-orbit reactor-orbit-b"/>
          <button className={"qp-payment-token "+(reactorState===1?"token-launched":"")} draggable onDragStart={e=>e.dataTransfer.setData("text/plain","quickpay-token")} onClick={runReactor} aria-label="Pick up sample payment token"><span>£</span><strong>24.50</strong><small>PAYMENT TOKEN <b>↗</b></small></button>
          <div className={"qp-reactor-scanner "+(reactorState===1?"is-scanning":reactorState===2?"is-confirmed":"")} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();runReactor();}} role="button" tabIndex={0} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();runReactor();}}} onClick={runReactor} aria-label="Drop or click to scan payment token"><div className="qp-scanner-corners"><i/><i/><i/><i/></div><div className="qp-scanner-symbol">{reactorState===2?<CheckCircle2 size={45}/>:<ScanLine size={45}/>}</div><strong>{reactorState===2?"PAYMENT VERIFIED":reactorState===1?"VERIFYING PAYMENT":"DROP TO SCAN"}</strong><small>{reactorState===2?"Demo complete · No money moved":"Drag the token here or tap to activate"}</small><div className="qp-scanner-sweep"/></div>
          <div className="qp-reactor-readout"><span>NETWORK <b>READY</b></span><span>ENCRYPTION <b>ACTIVE</b></span><span>STATUS <b>{reactorState===2?"VERIFIED":"AWAITING"}</b></span></div>
          <button className="qp-reactor-reset" onClick={()=>setReactorState(0)}>RESET SIMULATION <ArrowRight size={12}/></button>
        </div>
      </section>

      <section className="qp-experience-section" id="experience">
        <div className="qp-section-intro qp-reveal"><span className="qp-section-kicker">01 / THE EXPERIENCE</span><h2>Small actions.<br/><em>Big difference.</em></h2><p>QuickPay is designed around the moments that matter: asking for a payment, making it, and knowing it is complete.</p></div>
        <div className="qp-experience-grid">
          <article className="qp-experience-card qp-card-scan qp-reveal"><div className="qp-card-index">01 — FOR CUSTOMERS</div><div className="qp-scan-visual"><div className="qp-scan-frame"><div className="qp-fake-qr large"><span/><span/><span/><i/><i/><i/><b/><b/><b/><em/><em/><em/></div><div className="qp-scan-beam"/></div><span className="qp-scan-orbit orbit-a"/><span className="qp-scan-orbit orbit-b"/></div><h3>One scan.<br/>You're on your way.</h3><p>No complicated journey. Customers open a clear checkout from a QR code or shared link.</p><a href="/pay">See customer checkout <ArrowUpRight size={14}/></a></article>
          <article className="qp-experience-card qp-card-control qp-reveal"><div className="qp-card-index">02 — FOR BUSINESSES</div><div className="qp-control-visual"><div className="qp-mini-dashboard"><div className="qp-mini-top"><span/><span/><span/></div><div className="qp-mini-title">Payment activity <small>YOUR WORKSPACE</small></div><div className="qp-mini-number">£2,840.50 <i>↗</i></div><div className="qp-mini-chart"><svg viewBox="0 0 300 90" role="img" aria-label="Illustrative upward payment activity line"><defs><linearGradient id="qpChartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#8d7aff" stopOpacity=".32"/><stop offset="1" stopColor="#8d7aff" stopOpacity="0"/></linearGradient></defs><path d="M0 72 C25 68 28 49 55 55 S88 64 108 40 S145 49 164 29 S201 42 219 19 S266 27 300 5 L300 90 L0 90Z" fill="url(#qpChartFill)"/><path d="M0 72 C25 68 28 49 55 55 S88 64 108 40 S145 49 164 29 S201 42 219 19 S266 27 300 5" fill="none" stroke="#9a89ff" strokeWidth="2.5" strokeLinecap="round"/></svg></div><div className="qp-mini-rows"><span>QR counter <b>Active</b></span><span>Staff access <b>Managed</b></span></div></div></div><h3>Your business.<br/>Your overview.</h3><p>Bring staff access, QR payment journeys and payment records into one organised workspace.</p><a className="qp-rocket-launch" href="/business?mode=signup">Explore business tools <ArrowUpRight size={14}/></a></article>
          <article className="qp-experience-card qp-card-security qp-reveal"><div className="qp-card-index">03 — TRUST BY DESIGN</div><div className="qp-security-visual"><div className="qp-security-ring ring-one"/><div className="qp-security-ring ring-two"/><div className="qp-security-core"><Fingerprint size={52}/><span>SECURE</span></div><span className="qp-security-node node-one"><LockKeyhole size={15}/></span><span className="qp-security-node node-two"><ShieldCheck size={15}/></span><span className="qp-security-node node-three"><CheckCircle2 size={15}/></span></div><h3>Security isn't<br/>an afterthought.</h3><p>Checkout is handled by the payment provider. QuickPay focuses on your workspace and payment experience.</p><a href="#difference">Our approach <ArrowUpRight size={14}/></a></article>
        </div>
      </section>

      <section className="qp-interactive-band" id="difference">
        <div className="qp-interactive-copy qp-reveal"><span className="qp-section-kicker">02 / FEEL THE FLOW</span><h2>Not another<br/>payment page.<br/><em>A better flow.</em></h2><p>Change the amount and step through a sample customer journey. This is a product demo, not a real payment.</p><div className="qp-amount-control"><label htmlFor="qp-demo-amount">TRY AN AMOUNT</label><div><span>£</span><input id="qp-demo-amount" inputMode="decimal" value={amount} onChange={e=>{const v=e.target.value.replace(/[^0-9.]/g,"").slice(0,7);if(/^\d{0,4}(\.\d{0,2})?$/.test(v))setAmount(v);}} aria-label="Demo payment amount in pounds"/></div></div></div>
        <div className="qp-flow-demo qp-reveal"><div className="qp-flow-head"><span>INTERACTIVE DEMO</span><span>NOT A LIVE TRANSACTION</span></div><div className="qp-flow-track"><div className="qp-flow-line"><i style={{width:`${(step+1)*33.333}%`}}/></div>{["Request","Scan","Confirmed"].map((label,i)=><button type="button" key={label} onClick={()=>setStep(i)} className={step===i?"active":step>i?"complete":""}><span>{step>i?<Check size={15}/>:i+1}</span><small>{label}</small></button>)}</div><div className="qp-flow-state"><div className="qp-flow-state-icon">{step===0?<WalletCards size={25}/>:step===1?<ScanLine size={25}/>:<CheckCircle2 size={25}/>}</div><div className="qp-flow-state-copy"><small>STEP 0{step+1} / 03</small><h3>{["A payment is ready.","The customer scans.","Payment is confirmed."][step]}</h3><p>{["A business prepares a checkout with the amount and reference.","The customer opens the secure checkout from a QR code or link.","The payment provider confirms the result and the business can review its records."][step]}</p></div></div><div className="qp-flow-demo-bottom"><span>DEMO TOTAL <strong>£{(Number(amount)||0).toFixed(2)}</strong></span><button type="button" onClick={nextStep}>{step===2?"Replay journey":"Next step"} <ArrowRight size={15}/></button></div></div>
      </section>

      <section className="qp-why-section">
        <div className="qp-why-heading qp-reveal"><span className="qp-section-kicker">03 / WHY QUICKPAY</span><h2>Better isn't louder.<br/><em>It's more considered.</em></h2><p>We focus on making the whole payment experience work together — not just putting a pay button on a screen.</p></div>
        <div className="qp-why-list">
          <article className="qp-why-row qp-reveal"><span>01</span><div><h3>Designed for both sides</h3><p>Customers get a straightforward checkout. Businesses get a dedicated place to manage their operation.</p></div><Layers3 size={23}/></article>
          <article className="qp-why-row qp-reveal"><span>02</span><div><h3>Clarity at every step</h3><p>From payment request to payment record, the goal is to make status and next steps easier to understand.</p></div><Activity size={23}/></article>
          <article className="qp-why-row qp-reveal"><span>03</span><div><h3>Security with clear boundaries</h3><p>Card details are entered with the payment provider, while QuickPay provides the business experience around it.</p></div><ShieldCheck size={23}/></article>
          <article className="qp-why-row qp-reveal"><span>04</span><div><h3>Built to grow with your team</h3><p>Business workspaces bring staff access and payment tools into one organised place.</p></div><Users size={23}/></article>
        </div>
      </section>

      <section className="qp-final-cta" id="about"><div className="qp-final-cta-orb"/><div className="qp-final-inner qp-reveal"><span className="qp-section-kicker">04 / THE QUICKPAY IDEA</span><h2>Make every payment<br/><em>feel effortless.</em></h2><p>We're building a clearer way for businesses and customers to meet at the moment that matters: getting paid.</p><a href="/business?mode=signup" className="qp-hero-cta qp-rocket-launch">Create your workspace <ArrowRight size={17}/></a><small>Independent project · Card payments processed by Stripe</small></div></section>
      <footer className="qp-overview-footer qp-footer-dark"><a className="qp-overview-brand" href="/"><span><QrCode size={18}/></span> quickpay<span className="qp-overview-dot">.</span></a><div><a href="/pay">Customer checkout</a><a className="qp-rocket-launch" href="/business">For businesses</a><a href="/fundraise">Community</a></div><small>Payments should feel straightforward. · Card payments processed by Stripe.</small></footer>
    </main>
  );
}
