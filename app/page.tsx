// Deployment trigger: harmless source-only change to verify the Vercel Git integration.
"use client";

import { useEffect, useState } from "react";
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Building2, Check, CheckCircle2, CircleDot, LockKeyhole, QrCode, Receipt, ScanLine, ShieldCheck, Users, WalletCards } from "lucide-react";
import QuickPayBrand from "@/components/QuickPayBrand";
import QuickPayPublicNav from "@/components/QuickPayPublicNav";

const qrPattern = "1111111001001011111111001011010100101110111010010101001000111111101000101111111001101010010110101011000100110110101001110001110001100101011010011101111001011011111111111011000100110110001001111111101100100010010001000111111101110101010010011111111";

function DecorativeQr() {
  return <div className="qpx-fake-qr" aria-hidden="true">{qrPattern.slice(0,49).split("").map((cell,index)=><i className={cell==="1"?"on":""} key={index}/>)}</div>;
}

export default function Home() {
  const [demoState,setDemoState] = useState<0|1|2>(0);
  const [amount,setAmount] = useState(2450);

  useEffect(()=>{
    const targets=Array.from(document.querySelectorAll<HTMLElement>(".qpx-reveal"));
    const updateScrollProgress=()=>{const max=document.documentElement.scrollHeight-window.innerHeight;document.documentElement.style.setProperty("--qpx-scroll-progress",String(max>0?window.scrollY/max:0));};
    updateScrollProgress();
    window.addEventListener("scroll",updateScrollProgress,{passive:true});
    const observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if(entry.isIntersecting){entry.target.classList.add("is-visible");observer.unobserve(entry.target);}
      });
    },{threshold:.12});
    targets.forEach(target=>observer.observe(target));
    return ()=>{observer.disconnect();window.removeEventListener("scroll",updateScrollProgress);};
  },[]);

  function runDemo(){
    if(demoState===1)return;
    setDemoState(1);
    window.setTimeout(()=>setDemoState(2),1050);
  }
  const formattedAmount=(amount/100).toLocaleString("en-GB",{style:"currency",currency:"GBP"});

  return (
    <main className="qpx-home">
      <div className="qpx-scroll-progress" aria-hidden="true"/>
      <QuickPayPublicNav />

      <section className="qpx-hero">
        <div className="qpx-hero-bar"><span>Q P / DIGITAL PAYMENT SYSTEM</span><span>DESIGNED TO <strong>MOVE YOU FORWARD</strong></span><span>QR / BUSINESS / CUSTOMER</span></div>
        <div className="qpx-hero-layout">
          <div className="qpx-hero-copy">
            <span className="qpx-kicker">A NEW ROUTE TO CHECKOUT</span>
            <h1>YOUR BUSINESS.<br/><em>IN BETTER VIEW.</em></h1>
            <p>QuickPay brings QR-led checkout together with staff access, individual QR profiles and payment records—so the important details are easier to manage.</p>
            <div className="qpx-hero-actions"><a href="/business?mode=signup" className="qpx-primary-cta qp-rocket-launch">Create your workspace <ArrowUpRight size={17}/></a><a href="#flow" className="qpx-quiet-cta">Explore the system <ArrowDownRight size={16}/></a></div>
            <div className="qpx-hero-team-link"><span>Already part of a team?</span><a href="#staff-access">Go to staff access <ArrowDownRight size={14}/></a></div>
            <div className="qpx-proofline"><span><ShieldCheck size={14}/> Provider-led checkout</span><span><Activity size={14}/> Clear payment records</span><span><LockKeyhole size={14}/> Owner-controlled access</span></div>
          </div>

          <div className="qpx-product-preview qpx-reveal" aria-label="Illustrative QuickPay business workspace preview">
            <div className="qpx-preview-window">
              <div className="qpx-preview-chrome">
                <div className="qpx-preview-dots"><i/><i/><i/></div>
                <span>QUICKPAY / BUSINESS</span>
                <b><span/> PRODUCT PREVIEW</b>
              </div>
              <div className="qpx-preview-app">
                <aside className="qpx-preview-sidebar">
                  <div className="qpx-preview-monogram">Q<span>.</span></div>
                  <small>WORKSPACE</small>
                  <div className="qpx-preview-nav active"><span className="qpx-preview-nav-icon">⌂</span> Overview</div>
                  <div className="qpx-preview-nav"><Users size={14}/> Team</div>
                  <div className="qpx-preview-nav"><QrCode size={14}/> QR profiles</div>
                  <div className="qpx-preview-nav"><Receipt size={14}/> Payments</div>
                  <div className="qpx-preview-sidebar-foot"><span className="qpx-preview-avatar">N</span><span><strong>Northside</strong><small>Sample workspace</small></span></div>
                </aside>
                <div className="qpx-preview-main">
                  <div className="qpx-preview-greeting">
                    <div><small>OVERVIEW / 01</small><h2>Your business,<br/><em>in view.</em></h2></div>
                    <span className="qpx-preview-date">SAMPLE DATA · 7 DAYS</span>
                  </div>
                  <div className="qpx-preview-metrics">
                    <div><small>TEAM MEMBERS</small><strong>08</strong><span>Staff profiles</span></div>
                    <div><small>QR PROFILES</small><strong>08</strong><span>Individual access</span></div>
                    <div><small>PAYMENT RECORDS</small><strong>124</strong><span>Illustrative only</span></div>
                  </div>
                  <div className="qpx-preview-lower">
                    <section className="qpx-preview-activity">
                      <div className="qpx-preview-card-head"><strong>Activity overview</strong><span>EXAMPLE TREND</span></div>
                      <div className="qpx-preview-chart">
                        <div className="qpx-preview-chart-lines"><i/><i/><i/></div>
                        <svg viewBox="0 0 440 120" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="qpxChartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#9ac76b" stopOpacity=".25"/><stop offset="1" stopColor="#9ac76b" stopOpacity="0"/></linearGradient></defs><path className="qpx-preview-chart-area" d="M0 92 C35 88 45 72 82 77 S128 96 164 61 S205 71 240 48 S287 66 324 31 S385 49 440 12 L440 120 L0 120Z"/><path className="qpx-preview-chart-line" d="M0 92 C35 88 45 72 82 77 S128 96 164 61 S205 71 240 48 S287 66 324 31 S385 49 440 12"/></svg>
                      </div>
                      <div className="qpx-preview-chart-labels"><span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span><span>SUN</span></div>
                    </section>
                    <section className="qpx-preview-team">
                      <div className="qpx-preview-card-head"><strong>Team access</strong><span>08 ACTIVE</span></div>
                      <div className="qpx-preview-avatars"><i>AM</i><i>JD</i><i>SK</i><b>+5</b></div>
                      <strong className="qpx-preview-team-title">Every role, organised.</strong>
                      <p>Staff profiles and individual QR entry points, all in one place.</p>
                      <div className="qpx-preview-team-link"><Users size={13}/> View team <ArrowUpRight size={13}/></div>
                    </section>
                  </div>
                  <div className="qpx-preview-disclaimer"><ShieldCheck size={12}/> Demonstration interface · figures are illustrative, not live account data.</div>
                </div>
              </div>
            </div>
            <div className="qpx-preview-float"><span><Check size={14}/></span><div><strong>One focused workspace</strong><small>Team · QR profiles · Records</small></div></div>
          </div>
        </div>
        <div className="qpx-hero-bottom"><span>01 — ONE SYSTEM, TWO SIDES</span><span>SCROLL TO EXPLORE <b>↓</b></span><span>BUILT FOR CLARITY</span></div>
      </section>

            <div className="qpx-signal-strip" aria-label="QuickPay features">
        <div><span>01</span><strong>QR-led checkout</strong><small>A direct route from scan to checkout.</small></div>
        <div><span>02</span><strong>Staff-specific access</strong><small>Individual dashboards and QR profiles.</small></div>
        <div><span>03</span><strong>Clear payment records</strong><small>Review provider-confirmed activity.</small></div>
      </div>

      <section className="qpx-section qpx-path" id="flow">
        <div className="qpx-section-inner">
          <div className="qpx-section-head qpx-reveal"><div className="qpx-index">02 / THE CUSTOMER JOURNEY</div><div><h2>Three clear steps.<br/><em>No unnecessary detours.</em></h2><p>QuickPay is shaped around the moments that matter. A customer knows what they are paying. A business can review what happened.</p></div></div>
          <div className="qpx-steps">
            <article className="qpx-step qpx-reveal"><div className="qpx-step-no"><span>01 / REQUEST</span><QrCode size={17}/></div><div className="qpx-step-symbol"><QrCode size={25}/></div><h3>Set the destination.</h3><p>A business creates a payment journey with a clear amount and reference.</p></article>
            <article className="qpx-step qpx-reveal"><div className="qpx-step-no"><span>02 / CHECKOUT</span><ScanLine size={17}/></div><div className="qpx-step-symbol"><ScanLine size={25}/></div><h3>Scan and continue.</h3><p>Customers open a focused checkout from a QR code or a shared link.</p></article>
            <article className="qpx-step qpx-reveal"><div className="qpx-step-no"><span>03 / RECORD</span><CheckCircle2 size={17}/></div><div className="qpx-step-symbol"><CheckCircle2 size={25}/></div><h3>Know where it stands.</h3><p>Provider-confirmed results can be reviewed in the business payment records.</p></article>
          </div>
        </div>
      </section>

      <section className="qpx-section qpx-workspace" id="workspace">
        <div className="qpx-section-inner">
          <div className="qpx-section-head qpx-reveal"><div className="qpx-index">03 / THE BUSINESS SIDE</div><div><h2>One workspace.<br/><em>Your operation in view.</em></h2><p>Keep the day-to-day essentials together: staff access, individual QR codes, business details and payment activity.</p></div></div>
          <div className="qpx-workspace-grid">
            <div className="qpx-workspace-copy qpx-reveal"><h3>Designed around the people running the business.</h3><p>QuickPay gives owners a dedicated place to organise their team and understand activity without turning every task into another admin exercise.</p><div className="qpx-workspace-points"><span><CheckCircle2 size={16}/> Individual staff access and QR codes</span><span><CheckCircle2 size={16}/> Business profile and workspace settings</span><span><CheckCircle2 size={16}/> Payment records and clear statuses</span></div><a href="/business?mode=signup" className="qpx-primary-cta qp-rocket-launch">Build your workspace <ArrowUpRight size={16}/></a></div>
            <div className="qpx-dashboard-demo qpx-reveal">
              <div className="qpx-dash-top"><span>QUICKPAY / BUSINESS CONSOLE</span><b>● WORKSPACE PREVIEW</b></div>
              <div className="qpx-dash-body"><div className="qpx-dash-left"><div className="qpx-dash-title">PAYMENT ACTIVITY / SAMPLE DATA</div><div className="qpx-dash-total">£2,840.50 <small>↗ illustrative</small></div><div className="qpx-dash-chart"><svg viewBox="0 0 420 120" preserveAspectRatio="none" aria-label="Illustrative activity trend"><path d="M0 97 C36 93 32 73 70 80 S110 98 145 61 S193 75 225 45 S271 64 302 29 S355 47 420 8"/></svg></div></div><aside className="qpx-dash-side"><div className="qpx-dash-title">STAFF QR / SAMPLE</div><DecorativeQr/><small>Individual payment link</small><div className="qpx-dash-list"><span/><span/><span/></div></aside></div>
              <div className="qpx-dash-metrics"><div><small>ACTIVE STAFF</small><strong>08</strong></div><div><small>QR CODES</small><strong>08</strong></div><div><small>PAYMENTS</small><strong>124</strong></div></div>
              <div className="qpx-dashboard-float">↗ YOUR BUSINESS / YOUR CONTROL</div>
            </div>
          </div>
        </div>
      </section>


      <section className="qpx-section qpx-access" id="staff-access">
        <div className="qpx-section-inner">
          <div className="qpx-section-head qpx-reveal">
            <div className="qpx-index">04 / ACCESS FOR YOUR TEAM</div>
            <div><h2>One platform.<br/><em>A clear route for every role.</em></h2><p>Staff and business owners have separate sign-in routes, so each person can get to the tools they actually need.</p></div>
          </div>
          <div className="qpx-access-layout">
            <div className="qpx-access-intro qpx-reveal">
              <span className="qpx-access-label"><span/> FOR THE PEOPLE ON SHIFT</span>
              <h3>Your shift starts<br/>with a simple sign-in.</h3>
              <p>Staff members use their personal passcode to open their own QuickPay dashboard. From there, they can see their payment activity and access their individual QR code.</p>
              <div className="qpx-access-steps">
                <div><b>01</b><span><strong>Enter your passcode</strong><small>Use the 6–10 digit code provided by your business.</small></span></div>
                <div><b>02</b><span><strong>Open your dashboard</strong><small>See your own recorded payments and activity.</small></span></div>
                <div><b>03</b><span><strong>Share your QR code</strong><small>Let customers reach your personal payment link.</small></span></div>
              </div>
            </div>
            <article className="qpx-staff-panel qpx-reveal">
              <div className="qpx-staff-panel-head"><span>QUICKPAY / STAFF PORTAL</span><span>TEAM ACCESS · 01</span></div>
              <div className="qpx-staff-panel-content">
                <div className="qpx-staff-icon"><LockKeyhole size={25}/></div>
                <div className="qpx-staff-panel-kicker">EMPLOYEE SIGN IN</div>
                <h3>Your dashboard.<br/><em>Your shift.</em></h3>
                <p>Have your staff passcode ready. Your secure sign-in opens your personal payment and QR overview.</p>
                <a href="/staff" className="qpx-staff-login qp-rocket-launch">Open staff sign in <ArrowUpRight size={17}/></a>
              </div>
              <div className="qpx-staff-panel-foot"><span><ShieldCheck size={14}/> Individual staff access</span><span>QUICKPAY / TEAM</span></div>
            </article>
          </div>
          <div className="qpx-access-owner qpx-reveal">
            <span><Building2 size={17}/> BUSINESS OWNERS</span>
            <p>Need to manage the wider operation?</p>
            <a href="/business?mode=login" className="qp-rocket-launch">Open the business workspace <ArrowUpRight size={15}/></a>
          </div>
        </div>
      </section>
      <section className="qpx-section qpx-demo" id="demo">
        <div className="qpx-section-inner qpx-demo-grid">
          <div className="qpx-demo-copy qpx-reveal"><span className="qpx-kicker" style={{color:"#779748"}}>05 / INTERACTIVE STUDY</span><h2>See the payment<br/><em>flow, in motion.</em></h2><p>Change the sample amount and run a demonstration of the customer journey. It is a visual demo only; it does not initiate a real payment.</p></div>
          <div className="qpx-sim qpx-reveal">
            <div className="qpx-sim-top"><span>QUICKPAY / SANDBOX</span><span>DEMO 001</span></div>
            <div className="qpx-sim-price"><strong>{formattedAmount}</strong><span>GBP</span></div>
            <div className="qpx-sim-desc">Example payment request · Everyday Goods</div>
            <input aria-label="Adjust sample payment amount" type="range" min="500" max="10000" step="50" value={amount} disabled={demoState===1} onChange={e=>{setAmount(Number(e.target.value));setDemoState(0);}} style={{width:"100%",marginTop:19,accentColor:"#799b49"}}/>
            <div className="qpx-sim-track"/>
            <div className="qpx-sim-controls"><div className="qpx-sim-state"><span className="qpx-sim-state-icon">{demoState===2?<CheckCircle2 size={19}/>:demoState===1?<CircleDot size={19}/>:<WalletCards size={19}/>}</span><span><strong>{demoState===2?"Demo verified":demoState===1?"Checking sample…":"Request ready"}</strong><small>{demoState===2?"No money moved":demoState===1?"Simulating the checkout":"Adjust the amount, then run it"}</small></span></div><button className="qpx-sim-button" type="button" onClick={runDemo} disabled={demoState===1}>{demoState===2?"Run again":demoState===1?"Working…":"Run sample flow"} {demoState===2?<Check size={15}/>:<ArrowRight size={15}/>}</button></div>
            <div className="qpx-sim-note" aria-live="polite">CONCEPT SIMULATION · NO PAYMENT IS CREATED OR PROCESSED.</div>
          </div>
        </div>
      </section>

      <footer className="qpx-footer">
        <div className="qpx-footer-top"><div className="qpx-footer-message"><QuickPayBrand inverted/><h2>Make every step<br/><em>feel considered.</em></h2><p>A clearer way for customers and businesses to meet at the moment that matters: getting paid.</p></div><div className="qpx-footer-cta"><a href="/business?mode=signup" className="qpx-primary-cta qp-rocket-launch">Launch your workspace <ArrowUpRight size={17}/></a></div></div>
        <div className="qpx-footer-bottom"><span>© {new Date().getFullYear()} QUICKPAY · INDEPENDENT PROJECT</span><div className="qpx-footer-links"><a href="/pay">Customer checkout</a><a href="/staff">Staff access</a><a href="/business?mode=login" className="qp-rocket-launch">Business workspace</a><a href="/privacy">Privacy</a><a href="/fundraise">Community</a></div><span>Card payments processed by Stripe.</span></div>
      </footer>
    </main>
  );
}
