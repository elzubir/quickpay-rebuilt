"use client";

import { CreditCard, ScanLine, Waves } from "lucide-react";

export type QuickPayMotionScene = "tear" | "tide" | "rush";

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
        <div className="qp-motion-paper qp-motion-paper--top"><span>QUICKPAY / WORKSPACE</span></div>
        <div className="qp-motion-paper qp-motion-paper--bottom"><span>BUILT FOR THE WAY YOU TRADE</span></div>
        <div className="qp-motion-tear-flash"/>
        <div className="qp-motion-fragments"><i/><i/><i/><i/><i/><i/><i/></div>
        <div className="qp-motion-caption"><b>01 / REVEAL</b><strong>{caption}</strong></div>
      </>}

      {scene === "tide" && <>
        <div className="qp-motion-tide-backdrop"/>
        <svg className="qp-motion-tide-wave" viewBox="0 0 1440 900" preserveAspectRatio="none">
          <defs>
            <linearGradient id="qpMotionTideFill" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stopColor="#b5e6d3"/>
              <stop offset=".42" stopColor="#2f9b83"/>
              <stop offset="1" stopColor="#123b42"/>
            </linearGradient>
          </defs>
          <path d="M0 545 C180 485 290 610 470 548 C655 486 772 420 950 496 C1112 566 1265 604 1440 522 L1440 900 L0 900 Z" fill="url(#qpMotionTideFill)"/>
          <path d="M0 547 C180 487 290 612 470 550 C655 488 772 422 950 498 C1112 568 1265 606 1440 524" fill="none" stroke="#ecfff5" strokeWidth="10" opacity=".82"/>
          <path d="M0 595 C190 530 315 665 500 592 C688 520 812 480 990 548 C1160 610 1290 654 1440 584" fill="none" stroke="#d4f7ea" strokeWidth="3" opacity=".5"/>
        </svg>
        <div className="qp-motion-tide-copy"><Waves size={17}/><span>FLOW / RESET / MOVE</span><strong>{caption}</strong></div>
        <div className="qp-motion-tide-spray"><i/><i/><i/><i/><i/><i/></div>
      </>}

      {scene === "rush" && <>
        <div className="qp-motion-rush-glow"/>
        <div className="qp-motion-speedlines"><i/><i/><i/><i/><i/><i/><i/><i/><i/></div>
        <div className="qp-motion-payment-card">
          <div className="qp-motion-payment-chip"><ScanLine size={15}/><span>QUICKPAY</span></div>
          <div className="qp-motion-payment-mark"><CreditCard size={29}/></div>
          <strong>Tap. Done.</strong>
          <small>PAYMENT IN MOTION</small>
        </div>
        <div className="qp-motion-contactless-rings"><i/><i/><i/></div>
        <div className="qp-motion-caption qp-motion-caption--light"><b>02 / QUICK CHECKOUT</b><strong>{caption}</strong></div>
      </>}
    </div>
  );
}
