import { supabaseAdmin } from "@/lib/supabase-admin";
import { hasAccessibleContrastOnWhite } from "@/lib/color-contrast.mjs";
export type PublicSection={id:string;title:string;description:string;enabled:boolean};
export type PublicSiteContent={brandName:string;logoUrl:string;primaryColor:string;accentColor:string;heroEyebrow:string;heroTitleLine1:string;heroTitleLine2:string;heroDescription:string;primaryCta:string;secondaryCta:string;footerDescription:string;announcement:string;journeyHeadingLine1:string;journeyHeadingLine2:string;journeyDescription:string;workspaceHeadingLine1:string;workspaceHeadingLine2:string;workspaceDescription:string;tapHeadingLine1:string;tapHeadingLine2:string;tapDescription:string;finalHeadingLine1:string;finalHeadingLine2:string;finalDescription:string;journeySteps:{title:string;description:string}[];sections:PublicSection[]};
export const defaultPublicSiteContent:PublicSiteContent={
 brandName:"QuickPay",logoUrl:"",primaryColor:"#176B58",accentColor:"#D9E8DF",
 heroEyebrow:"BUSINESS PAYMENTS",heroTitleLine1:"Know the person.",heroTitleLine2:"Know the payment.",
 heroDescription:"Bring staff QR profiles, business activity and payment records into one organised workspace.",
 primaryCta:"Create a workspace",secondaryCta:"Explore the workspace",
 footerDescription:"Tools for the people and records behind every payment.",announcement:"",
 journeyHeadingLine1:"One journey.",journeyHeadingLine2:"Three clear parts.",journeyDescription:"The tools around a payment should help a business understand who served the customer, which route they used and where the record belongs.",
 workspaceHeadingLine1:"Less hunting.",workspaceHeadingLine2:"More control.",workspaceDescription:"Instead of scattering everyday admin across separate tools, QuickPay brings the main jobs into a single business view.",
 tapHeadingLine1:"Contactless is",tapHeadingLine2:"the next step.",tapDescription:"Tap to Pay is planned for a dedicated QuickPay mobile app, so an eligible phone can become the contactless acceptance device. It is not available in this web workspace yet.",
 finalHeadingLine1:"A better organised",finalHeadingLine2:"way to run payments.",finalDescription:"Build the business workspace first. Payment acceptance features should only be switched on once their provider setup and full payment flow are ready.",
 journeySteps:[{title:"Set up the business",description:"Keep business details, branches and people under one owner-controlled workspace."},{title:"Prepare each route",description:"Give team members individual QR profiles. Mobile contactless acceptance is still being built."},{title:"Review the record",description:"See business activity with staff attribution and the relevant operational context."}],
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
  const content={...defaultPublicSiteContent,...(data?.content||{})} as PublicSiteContent;
  return {
   ...content,
   primaryColor:hasAccessibleContrastOnWhite(content.primaryColor)?content.primaryColor:defaultPublicSiteContent.primaryColor,
   accentColor:typeof content.accentColor==="string"&&/^#[0-9a-fA-F]{6}$/.test(content.accentColor)?content.accentColor:defaultPublicSiteContent.accentColor,
   sections:Array.isArray(data?.content?.sections)?data.content.sections:defaultPublicSiteContent.sections,
   journeySteps:Array.isArray(data?.content?.journeySteps)?data.content.journeySteps:defaultPublicSiteContent.journeySteps
  };
 }catch{return defaultPublicSiteContent;}
}
