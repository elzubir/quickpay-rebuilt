import Link from "next/link";
import Stripe from "stripe";
import {CheckCircle2,ArrowRight} from "lucide-react";
export const dynamic="force-dynamic";
export default async function FundraiseSuccess({searchParams}:{searchParams:Promise<{session_id?:string}>}){
 const {session_id}=await searchParams;let verified=false;
 if(session_id&&process.env.STRIPE_SECRET_KEY){try{const s=await new Stripe(process.env.STRIPE_SECRET_KEY,{apiVersion:"2026-09-30.endive"}).checkout.sessions.retrieve(session_id);verified=s.payment_status==="paid"&&s.metadata?.fundraiser==="barcelona_espanyol_2027"}catch{verified=false}}
 return <main className="fundraise-page fr-success"><div className="fr-success-card"><span className="fr-success-icon"><CheckCircle2 size={34}/></span><h1>{verified?"Thank you for backing the dream.":"We’re checking your payment."}</h1><p>{verified?"Stripe confirms your contribution was paid. Your support has been recorded for the Barcelona football training fundraiser.":"This page alone is not proof of payment. If you completed checkout, the payment provider will confirm it and our records will update shortly."}</p><Link className="fr-primary" href="/fundraise">Return to fundraiser <ArrowRight size={17}/></Link><p className="fr-small">Target: £10,000 by 31 March 2027 · Independent fundraiser, not an official RCD Espanyol campaign.</p></div></main>
}