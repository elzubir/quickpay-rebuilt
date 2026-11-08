"use client";

import { useEffect } from "react";

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

export default function AdSenseUnit() {
  useEffect(() => {
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (error) {
      // Ad blockers and unavailable ad inventory should not affect checkout.
      console.debug("AdSense is currently unavailable.", error);
    }
  }, []);

  return (
    <div className="adsense-wrap" aria-label="Advertisement">
      <span className="adsense-label">ADVERTISEMENT</span>
      <ins
        className="adsbygoogle"
        style={{ display: "block", minHeight: 90 }}
        data-ad-client="ca-pub-3804673073889274"
        data-ad-slot="5404636735"
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}
