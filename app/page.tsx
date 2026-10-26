"use client";
import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowUpRight, CheckCircle2, CreditCard, LockKeyhole, QrCode, ShieldCheck, Sparkles, WalletCards } from "lucide-react";

const appearance = {
  theme: "stripe",
  labels: "auto",
  inputs: "spaced",
  variables: {
    borderRadius: "4px",
    colorBackground: "#ffffff",
    colorDanger: "#df1b41",
    colorPrimary: "#0570de",
    colorSuccess: "#00c853",
    colorText: "#30313d",
    fontFamily: "default",
    fontSizeBase: "16px",
    spacingUnit: "4px"
  }
};

function money(value: string) { const n = Number(value); return Number.isFinite(n) ? n.toLocaleString("en-GB", { style: "currency", currency: "GBP" }) : "£0.00"; }

export default function Home() {
  const [amount,setAmount]=useState("12.50"),[reference,setReference]=useState(""),[staffId,setStaffId]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[showQr,setShowQr]=useState(false),[clientSecret,setClientSecret]=useState(""),[paymentStatus,setPaymentStatus]=useState("");
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "";

  useEffect(()=>{const p=new URLSearchParams(window.location.search);const a=p.get("amount");const r=p.get("reference");const s=p.get("staff");if(a&&Number(a)>=.5&&Number(a)<=10000)setAmount(a);if(r)setReference(r.slice(0,120));if(s){setStaffId(s);void fetch("/api/scan",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({staffId:s})}).catch(()=>{});}},[]);

  const checkoutUrl=useMemo(()=>{if(typeof window==="undefined")return "";const u=new URL(window.location.href);u.search="";u.searchParams.set("amount",amount);if(reference.trim())u.searchParams.set("reference",reference.trim());if(staffId.trim())u.searchParams.set("staff",staffId.trim());return u.toString();},[amount,reference,staffId]);

  async function pay(){
    setBusy(true);setError("");setPaymentStatus("");
    try{
      if(!publishableKey) throw new Error("Stripe payments are not configured yet. Please contact the business.");
      const response=await fetch("/api/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({amount,reference,staffId:staffId.trim()||undefined})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Unable to start checkout.");
      if(!data.client_secret)throw new Error("The payment provider did not return a checkout client secret.");
      setClientSecret(data.client_secret);
    }catch(e){setError(e instanceof Error?e.message:"Something went wrong.");setBusy(false);}
  }

  useEffect(()=>{
    if(!clientSecret||!publishableKey)return;
    let mounted=true;
    let form:any;
    const init=async()=>{
      try{
        const Stripe=(window as any).Stripe;
        if(!Stripe)throw new Error("Stripe.js could not be loaded. Refresh the page and try again.");
        const stripe=Stripe(publishableKey);
        const checkout=stripe.initCheckoutFormSdk({clientSecret,appearance});
        form=checkout.createForm({layout:"expanded"});
        form.mount("#checkout-form");
        const loadActionsResult=await checkout.loadActions();
        if(!mounted)return;
        if(loadActionsResult.type!=="success")throw new Error("Stripe could not initialize the payment form.");
        form.on("confirm",async(event:any)=>{
          try{
            setPaymentStatus("Processing payment…");
            await loadActionsResult.actions.confirm({formConfirmEvent:event});
            if(mounted)setPaymentStatus("Payment confirmation submitted. We are verifying it securely.");
          }catch(confirmError){
            if(mounted){setPaymentStatus("");setError(confirmError instanceof Error?confirmError.message:"Payment confirmation failed.");}
          }
        });
        if(mounted)setBusy(false);
      }catch(initError){if(mounted){setBusy(false);setError(initError instanceof Error?initError.message:"Could not load the Stripe payment form.");}}
    };
    void init();
    return()=>{mounted=false;try{form?.unmount?.();}catch{}};
  },[clientSecret,publishableKey]);

  return <main><nav className="nav wrap"><a className="brand" href="#"><span className="brand-mark"><QrCode size={21}/></span> quickpay<span className="brand-dot">.</span></a><div className="nav-right"><span className="secure-label"><LockKeyhole size={14}/> Secure checkout</span><a className="nav-link" href="/staff">Staff portal <ArrowUpRight size={15}/></a></div></nav>
  <section className="hero wrap"><div className="hero-copy"><div className="eyebrow"><span className="pulse"/> PAYMENTS, MADE SIMPLE</div><h1>Make paying<br/>the <span className="gradient-text">easy part.</span></h1><p className="hero-lead">A smoother way to pay. Scan a code, enter your amount, and check out securely in moments.</p><div className="hero-points"><span><ShieldCheck size={17}/> Secure payment processing</span><span><CheckCircle2 size={17}/> Clear payment confirmation</span></div><div className="trust-row"><div className="trust-icons"><span><LockKeyhole size={15}/></span><span><CreditCard size={15}/></span><span><ShieldCheck size={15}/></span></div><div><strong>Built with security in mind</strong><small>Your card details are handled by our payment provider.</small></div></div></div>
  <div className="checkout-card"><div className="card-top"><div><div className="card-kicker">QUICK CHECKOUT</div><h2>Pay for your service</h2><p>{clientSecret?"Complete your payment securely below.":"Enter the amount and continue securely."}</p></div><div className="card-icon"><WalletCards size={23}/></div></div>
  {!clientSecret?<form onSubmit={e=>{e.preventDefault();void pay();}}><label htmlFor="amount">Payment amount <span>GBP (£)</span></label><div className="amount-input"><span>£</span><input id="amount" type="number" min="0.50" max="10000" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} required/></div><label htmlFor="reference">Payment reference <span>OPTIONAL</span></label><input className="text-input" id="reference" maxLength={120} placeholder="e.g. Invoice #1042" value={reference} onChange={e=>setReference(e.target.value)}/><label htmlFor="staff">Staff code <span>OPTIONAL</span></label><input className="text-input" id="staff" placeholder="Enter staff ID if provided" value={staffId} onChange={e=>setStaffId(e.target.value)}/><div className="amount-summary"><span>Total to pay</span><strong>{money(amount)}</strong></div>{error&&<div className="error-box" role="alert">{error}</div>}<button className="pay-button" disabled={busy||!Number.isFinite(Number(amount))||Number(amount)<.5||Number(amount)>10000} type="submit">{busy?"Connecting securely…":<>Continue to secure payment <ArrowUpRight size={18}/></>}</button><button className="qr-button" type="button" onClick={()=>setShowQr(v=>!v)}><QrCode size={17}/>{showQr?"Hide checkout QR code":"Show checkout QR code"}</button>{showQr&&<div className="qr-box"><QRCodeSVG value={checkoutUrl} size={160} level="M" includeMargin/><p>Scan to open this payment setup.</p></div>}<div className="card-foot"><LockKeyhole size={14}/> Encrypted checkout <span/> Powered by Stripe</div></form>:<div><div id="checkout-form" className="stripe-form-container"/><div className="amount-summary"><span>Total to pay</span><strong>{money(amount)}</strong></div>{error&&<div className="error-box" role="alert">{error}</div>}{paymentStatus&&<div className="payment-status" role="status">{paymentStatus}</div>}<button className="qr-button" type="button" onClick={()=>{setClientSecret("");setPaymentStatus("");setError("");}}><ArrowUpRight size={17}/> Change payment details</button><div className="card-foot"><LockKeyhole size={14}/> Your card details are handled inside Stripe's hosted iframe <span/></div></div>}</div></section>
  <section className="features wrap"><div className="section-heading"><div className="eyebrow">DESIGNED FOR EVERYDAY PAYMENTS</div><h2>Simple for customers.<br/><span className="muted">Clearer for your team.</span></h2></div><div className="feature-grid"><article className="feature"><span className="feature-icon violet"><QrCode size={21}/></span><h3>QR-led checkout</h3><p>Give customers a quick route to a payment setup from a printed or shared code.</p></article><article className="feature"><span className="feature-icon mint"><ShieldCheck size={21}/></span><h3>Verified payments</h3><p>Payment totals should be based on signed provider events—not a success screen alone.</p></article><article className="feature"><span className="feature-icon amber"><Sparkles size={21}/></span><h3>Team visibility</h3><p>Staff reporting and attribution help owners understand activity across the team.</p></article></div></section><footer className="footer wrap"><a className="brand" href="#"><span className="brand-mark"><QrCode size={17}/></span> quickpay<span className="brand-dot">.</span></a><span>Payments should feel straightforward.</span><span className="footer-note">Card payments processed securely by Stripe.</span></footer></main>;
}
