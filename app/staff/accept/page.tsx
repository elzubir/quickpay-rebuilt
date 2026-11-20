"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import QuickPayBrand from "@/components/QuickPayBrand";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { readJwtSessionId, rememberBusinessSession } from "@/lib/session-preferences";
import "./accept.css";

export default function AcceptStaffInvitationPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Verifying your invitation…");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function accept() {
      try {
        const auth = getSupabaseBrowserClient();
        const { data, error: sessionError } = await auth.auth.getSession();
        if (sessionError) throw sessionError;
        if (!data.session) throw new Error("The invitation link did not create a session. Open the link from your email again, or ask the owner to resend it.");
        const token = data.session.access_token;
        const response = await fetch("/api/businesses/invitations/accept", {
          method: "POST", headers: { Authorization: "Bearer " + token }
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not accept this invitation.");
        const sessionId = readJwtSessionId(token);
        if (!sessionId) throw new Error("Your secure sign-in session could not be identified.");
        rememberBusinessSession(sessionId, true);
        const registered = await fetch("/api/business/session", {
          method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ rememberDevice: true })
        });
        const registeredBody = await registered.json();
        if (!registered.ok) throw new Error(registeredBody.error || "Your device session could not be registered.");
        if (active) {
          setMessage("Your team access is ready. Opening your workspace…");
          router.replace("/business/dashboard");
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Could not accept the invitation.");
      }
    }
    void accept();
    return () => { active = false; };
  }, [router]);
  return <main className="qps-accept"><header><QuickPayBrand href="/"/></header><section><span className="qps-accept-icon">{error?<ShieldCheck size={23}/>:<CheckCircle2 size={23}/>}</span><span className="qps-accept-kicker">QUICKPAY TEAM ACCESS</span><h1>{error?"Invitation needs attention":"You're joining a team"}</h1><p>{error || message}</p>{error&&<a href="/business?mode=login">Sign in to your QuickPay account</a>}</section></main>;
}
