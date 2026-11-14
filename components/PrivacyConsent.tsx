"use client";

import { useEffect, useRef, useState } from "react";

type Preferences = {
  analytics: boolean;
  advertising: boolean;
};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const STORAGE_KEY = "quickpay_privacy_choices_v1";
const GTM_ID = "GTM-P98TJGSF";
const ADSENSE_CLIENT = "ca-pub-3804673073889274";

export default function PrivacyConsent() {
  const [ready, setReady] = useState(false);
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [bannerOpen, setBannerOpen] = useState(false);
  const [customising, setCustomising] = useState(false);
  const [analyticsDraft, setAnalyticsDraft] = useState(false);
  const [advertisingDraft, setAdvertisingDraft] = useState(false);
  const consentModeReady = useRef(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<Preferences>;
        if (typeof saved.analytics === "boolean" && typeof saved.advertising === "boolean") {
          const next = { analytics: saved.analytics, advertising: saved.advertising };
          setPreferences(next);
          setAnalyticsDraft(next.analytics);
          setAdvertisingDraft(next.advertising);
        } else {
          setBannerOpen(true);
        }
      } else {
        setBannerOpen(true);
      }
    } catch {
      setBannerOpen(true);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || !preferences) return;

    const dataLayer = window.dataLayer ?? [];
    window.dataLayer = dataLayer;
    const gtag = (...args: unknown[]) => dataLayer.push(args);
    window.gtag = gtag;

    if (!consentModeReady.current) {
      gtag("consent", "default", {
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
        analytics_storage: "denied",
        functionality_storage: "granted",
        security_storage: "granted"
      });
      consentModeReady.current = true;
    }

    gtag("consent", "update", {
      ad_storage: preferences.advertising ? "granted" : "denied",
      ad_user_data: preferences.advertising ? "granted" : "denied",
      ad_personalization: preferences.advertising ? "granted" : "denied",
      analytics_storage: preferences.analytics ? "granted" : "denied",
      functionality_storage: "granted",
      security_storage: "granted"
    });

    if (preferences.analytics || preferences.advertising) {
      if (!document.getElementById("quickpay-gtm")) {
        dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
        const tagManager = document.createElement("script");
        tagManager.id = "quickpay-gtm";
        tagManager.async = true;
        tagManager.src = "https://www.googletagmanager.com/gtm.js?id=" + GTM_ID;
        document.head.appendChild(tagManager);
      }
    }

    if (preferences.advertising && !document.getElementById("quickpay-adsense")) {
      const ads = document.createElement("script");
      ads.id = "quickpay-adsense";
      ads.async = true;
      ads.crossOrigin = "anonymous";
      ads.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + ADSENSE_CLIENT;
      document.head.appendChild(ads);
    }
  }, [ready, preferences]);

  function saveChoices(next: Preferences) {
    setPreferences(next);
    setAnalyticsDraft(next.analytics);
    setAdvertisingDraft(next.advertising);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // The current tab still honours this choice for the rest of this visit.
    }
    setBannerOpen(false);
    setCustomising(false);
  }

  function openSettings() {
    setAnalyticsDraft(preferences?.analytics ?? false);
    setAdvertisingDraft(preferences?.advertising ?? false);
    setCustomising(true);
    setBannerOpen(true);
  }

  if (!ready) return null;

  return (
    <>
      {bannerOpen ? (
        <section className="qp-cookie-panel" role="dialog" aria-label="Privacy and cookie choices">
          <h2>You're in control of your privacy.</h2>
          <p>QuickPay uses essential storage for sign-in and security. Optional Google analytics and advertising tags stay off until you choose to allow them. <a href="/privacy">Read the Privacy notice</a>.</p>
          {customising && (
            <div className="qp-cookie-options">
              <div className="qp-cookie-settings-row">
                <span><strong>Essential storage</strong><small>Needed for sign-in, security and remembering this choice. Always active.</small></span>
                <span className="qp-cookie-essential">ON</span>
              </div>
              <div className="qp-cookie-settings-row">
                <span><strong>Analytics</strong><small>Allows Google Tag Manager and analytics tags configured by the site operator.</small></span>
                <button type="button" className="qp-cookie-toggle" role="switch" aria-checked={analyticsDraft} aria-label="Allow analytics" onClick={() => setAnalyticsDraft(value => !value)} />
              </div>
              <div className="qp-cookie-settings-row">
                <span><strong>Advertising</strong><small>Allows Google AdSense and advertising-related tags.</small></span>
                <button type="button" className="qp-cookie-toggle" role="switch" aria-checked={advertisingDraft} aria-label="Allow advertising" onClick={() => setAdvertisingDraft(value => !value)} />
              </div>
            </div>
          )}
          <div className="qp-cookie-actions">
            {customising ? (
              <>
                <button type="button" onClick={() => saveChoices({ analytics: false, advertising: false })}>Reject optional</button>
                <button type="button" className="qp-cookie-primary" onClick={() => saveChoices({ analytics: analyticsDraft, advertising: advertisingDraft })}>Save choices</button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => saveChoices({ analytics: false, advertising: false })}>Reject optional</button>
                <button type="button" onClick={() => setCustomising(true)}>Customise</button>
                <button type="button" className="qp-cookie-primary" onClick={() => saveChoices({ analytics: true, advertising: true })}>Accept all</button>
              </>
            )}
          </div>
        </section>
      ) : (
        <button type="button" className="qp-cookie-settings" onClick={openSettings}>Cookie settings</button>
      )}
    </>
  );
}
