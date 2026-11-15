"use client";

import { CheckCircle2, CreditCard, QrCode, Receipt, ScanLine, Waves } from "lucide-react";

export type QuickPayMotionScene = "tear" | "tide" | "rush";

export function QuickPayFlowIllustration({
  compact = false,
  variant = "dark"
}: {
  compact?: boolean;
  variant?: "dark" | "light";
}) {
  return (
    <div className={`qp-flow-illustration qp-flow-illustration--${variant} ${compact ? "is-compact" : ""}`} aria-hidden="true">
      <div className="qp-flow-track"><i/></div>
      <div className="qp-flow-node qp-flow-node--scan">
        <span><QrCode size={compact ? 17 : 20}/></span>
        <b>SCAN</b><small>Staff QR</small>
      </div>
      <div className="qp-flow-node qp-flow-node--tap">
        <span><CreditCard size={compact ? 17 : 20}/></span>
        <b>TAP</b><small>Secure checkout</small>
      </div>
      <div className="qp-flow-node qp-flow-node--record">
        <span><Receipt size={compact ? 17 : 20}/></span>
        <b>RECORD</b><small>Sale attributed</small>
      </div>
      <div className="qp-flow-courier"><CreditCard size={compact ? 11 : 13}/></div>
      <div className="qp-flow-scanline"/>
      <div className="qp-flow-verified"><CheckCircle2 size={12}/><span>CONNECTED FLOW</span></div>
    </div>
  );
}

export function QuickPayMotionOverlay({
  scene,
  caption = "A clearer way to move business forward"
}: {
  scene: QuickPayMotionScene;
  caption?: string;
}) {
  return (
    <div className={`qp-motion-overlay qp-motion-overlay--${scene}`} aria-hidden="true">
      {scene === "tear" && <>
        <div className="qp-motion-underpage"/>
        <div className="qp-motion-paper qp-motion-paper--top"><span>QUICKPAY / WORKSPACE</span><b>THE NEXT VIEW</b></div>
        <div className="qp-motion-paper qp-motion-paper--bottom"><span>BUILT AROUND YOUR BUSINESS</span><b>QUICKPAY</b></div>
        <div className="qp-motion-tear-seam"/>
        <svg className="qp-motion-tear-fibres" viewBox="0 0 1440 90" preserveAspectRatio="none">
          <path d="M0 39 L47 46 83 33 122 54 171 37 220 49 267 30 314 50 362 35 410 54 458 34 506 47 553 29 601 53 649 35 697 51 744 32 792 55 840 35 889 51 936 30 985 54 1032 36 1080 48 1127 30 1175 52 1223 36 1271 48 1318 33 1365 51 1440 38" />
        </svg>
        <div className="qp-motion-fragments"><i/><i/><i/><i/><i/><i/><i/><i/><i/></div>
        <div className="qp-motion-caption"><b>01 / PAGE REVEAL</b><strong>{caption}</strong></div>
      </>}

      {scene === "tide" && <>
        <div className="qp-motion-tide-backdrop"/>
        <svg className="qp-motion-tide-wave" viewBox="0 0 1440 900" preserveAspectRatio="none">
          <defs>
            <linearGradient id="qpMotionTideDeep" x1="0" x2="0.8" y1="0" y2="1">
              <stop offset="0" stopColor="#9de0c4"/>
              <stop offset=".35" stopColor="#329c83"/>
              <stop offset="1" stopColor="#103d46"/>
            </linearGradient>
            <linearGradient id="qpMotionTideFoam" x1="0" x2="1">
              <stop offset="0" stopColor="#d8fff0" stopOpacity=".3"/>
              <stop offset=".5" stopColor="#f4fff8"/>
              <stop offset="1" stopColor="#c1f4e1" stopOpacity=".35"/>
            </linearGradient>
          </defs>
          <path d="M0 565 C160 480 285 645 455 558 C625 470 780 420 935 500 C1105 590 1260 620 1440 520 L1440 900 L0 900Z" fill="#164a50" opacity=".72"/>
          <path d="M0 535 C170 450 290 610 470 535 C650 458 785 405 955 475 C1120 545 1285 600 1440 490 L1440 900 L0 900Z" fill="url(#qpMotionTideDeep)"/>
          <path d="M0 535 C170 450 290 610 470 535 C650 458 785 405 955 475 C1120 545 1285 600 1440 490" fill="none" stroke="url(#qpMotionTideFoam)" strokeWidth="11" opacity=".94"/>
          <path d="M0 580 C190 505 315 665 500 582 C690 500 820 465 1000 530 C1160 588 1300 640 1440 560" fill="none" stroke="#d8fff0" strokeWidth="3" opacity=".47"/>
          <path d="M0 625 C180 555 340 690 520 625 C710 558 850 515 1025 578 C1195 640 1320 675 1440 612" fill="none" stroke="#c8f36d" strokeWidth="2" opacity=".28"/>
        </svg>
        <div className="qp-motion-tide-copy"><Waves size={19}/><span>PEOPLE / PLACES / OPERATIONS</span><strong>{caption}</strong></div>
        <div className="qp-motion-tide-spray"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div>
        <div className="qp-motion-tide-foam"/>
      </>}

      {scene === "rush" && <>
        <div className="qp-motion-rush-glow"/>
        <div className="qp-motion-speedlines"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div>
        <div className="qp-motion-pos-terminal">
          <div className="qp-motion-pos-screen"><ScanLine size={18}/><span>QUICKPAY</span></div>
          <div className="qp-motion-pos-pad"><i/><i/><i/><i/><i/><i/></div>
          <small>READY TO PAY</small>
        </div>
        <div className="qp-motion-payment-card">
          <div className="qp-motion-payment-chip"><ScanLine size={15}/><span>QUICKPAY</span></div>
          <div className="qp-motion-payment-mark"><CreditCard size={28}/></div>
          <strong>Tap. Done.</strong>
          <small>PAYMENT IN MOTION</small>
        </div>
        <div className="qp-motion-contactless-rings"><i/><i/><i/></div>
        <div className="qp-motion-receipt"><Receipt size={15}/><span>RECEIPT</span><b>READY</b></div>
        <div className="qp-motion-caption qp-motion-caption--light"><b>03 / QUICK CHECKOUT</b><strong>{caption}</strong></div>
      </>}
    </div>
  );
}
