import { supabaseAdmin } from "@/lib/supabase-admin";
export type PublicSection={id:string;title:string;description:string;enabled:boolean};
export type PublicSiteContent={brandName:string;logoUrl:string;primaryColor:string;accentColor:string;heroEyebrow:string;heroTitleLine1:string;heroTitleLine2:string;heroDescription:string;primaryCta:string;secondaryCta:string;footerDescription:string;announcement:string;sections:PublicSection[]};
export const defaultPublicSiteContent:PublicSiteContent={
 brandName:"QuickPay",logoUrl:"",primaryColor:"#176B58",accentColor:"#D9E8DF",
 heroEyebrow:"BUSINESS PAYMENTS",heroTitleLine1:"Know the person.",heroTitleLine2:"Know the payment.",
 heroDescription:"Bring staff QR profiles, business activity and payment records into one organised workspace.",
 primaryCta:"Create a workspace",secondaryCta:"Explore the workspace",
 footerDescription:"Tools for the people and records behind every payment.",announcement:"",
 sections:[
  {id:"people",title:"Know who has access.",description:"Manage staff access and connect each profile to its assigned QR destination.",enabled:true},
  {id:"records",title:"Keep activity together.",description:"Review transactions, refunds and operational changes in context.",enabled:true},
  {id:"tools",title:"Organise the details.",description:"Keep products, payment links, locations and reports within reach.",enabled:true}
 ]
};
export async function getPublicSiteContent():Promise<PublicSiteContent>{
 try{
  const db=supabaseAdmin();
  const {data}=await db.from("quickpay_site_content").select("content").eq("content_key","public_site").maybeSingle();
  return {...defaultPublicSiteContent,...(data?.content||{}),sections:Array.isArray(data?.content?.sections)?data.content.sections:defaultPublicSiteContent.sections};
 }catch{return defaultPublicSiteContent;}
}
