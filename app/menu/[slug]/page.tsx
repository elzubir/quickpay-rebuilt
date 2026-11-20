"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useParams } from "next/navigation";
import { BookOpen, Clock3, Store } from "lucide-react";
import "./menu.css";

type MenuData = {
  business: { name: string; industry: string | null; logo_url: string | null; brand_primary_color: string; brand_accent_color: string; support_email: string | null };
  items: { id: string; name: string; description: string | null; category: string | null; price_pence: number; currency: string; active: boolean }[];
};

function money(pence: number) {
  return (pence / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" });
}

export default function PublicMenuPage() {
  const params = useParams<{ slug: string }>();
  const [data, setData] = useState<MenuData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/public-menu/" + encodeURIComponent(params.slug), { cache: "no-store" })
      .then(async response => { const body = await response.json(); if (!response.ok) throw new Error(body.error || "Menu unavailable."); return body as MenuData; })
      .then(body => { if (!cancelled) setData(body); })
      .catch(reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : "Menu unavailable."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [params.slug]);

  const groups = useMemo(() => {
    const map = new Map<string, MenuData["items"]>();
    for (const item of data?.items || []) {
      const key = item.category?.trim() || "Menu";
      map.set(key, [...(map.get(key) || []), item]);
    }
    return [...map.entries()];
  }, [data]);
  const style = { "--menu-primary": data?.business.brand_primary_color || "#176b58", "--menu-accent": data?.business.brand_accent_color || "#c8f36d" } as CSSProperties;

  if (loading) return <main className="qp-menu-public" style={style}><div className="qp-menu-loading">Loading menu…</div></main>;
  if (error || !data) return <main className="qp-menu-public"><section className="qp-menu-error"><span><BookOpen size={24}/></span><h1>Menu unavailable</h1><p>{error || "This menu could not be found."}</p></section></main>;

  return <main className="qp-menu-public" style={style}>
    <header className="qp-menu-header">
      <span className="qp-menu-brand">{data.business.logo_url ? <img src={data.business.logo_url} alt={data.business.name + " logo"}/> : <Store size={25}/>}</span>
      <span className="qp-menu-kicker">MENU</span>
      <h1>{data.business.name}</h1>
      <p>Browse our available items</p>
      <div className="qp-menu-hours"><Clock3 size={14}/> Prices shown in GBP</div>
    </header>
    {data.items.length ? <div className="qp-menu-content">
      {groups.map(([category, items]) => <section className="qp-menu-category" key={category}>
        <h2>{category}</h2>
        <div className="qp-menu-items">{items.map(item => <article className="qp-menu-item" key={item.id}>
          <div><h3>{item.name}</h3>{item.description && <p>{item.description}</p>}</div>
          <strong>{money(item.price_pence)}</strong>
        </article>)}</div>
      </section>)}
    </div> : <section className="qp-menu-empty"><BookOpen size={25}/><h2>Menu coming soon</h2><p>This business hasn't published any available items yet.</p></section>}
    <footer className="qp-menu-footer">
      <p>To pay, ask a member of staff for a QuickPay payment QR or contactless payment.</p>
      {data.business.support_email && <a href={"mailto:" + data.business.support_email}>Contact {data.business.name}</a>}
      <small>Powered by QuickPay</small>
    </footer>
  </main>;
}
