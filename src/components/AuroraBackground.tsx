import React, { useEffect, useRef } from 'react';

/**
 * Living Biometric Passport + Sunrise Flight + Traveler's Journal Background (1 + 2 + 3):
 * 1) Real biometric passport guilloché wave lines, meridians & compass rose watermarks.
 * 2) Warm sunrise-in-flight gradient + gently breathing watercolor light washes & dashed air routes.
 * 3) Moleskine dot-grid + translucent EU airport postage/visa stamps on margins with zero-rerender scroll parallax.
 * 100% GPU-composited (no heavy CSS blur filters), crisp WCAG AA readability, full prefers-reduced-motion support.
 */
export const AuroraBackground = React.memo(function AuroraBackground() {
  const leftStampsRef = useRef<HTMLDivElement>(null);
  const rightStampsRef = useRef<HTMLDivElement>(null);
  const compassRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) return;

    let rafId = 0;
    const applyParallax = () => {
      rafId = 0;
      const y = window.scrollY;
      // Gentle capped drift so stamps stay gracefully framed on long pages
      const slowDrift = -Math.min(180, y * 0.065);
      const medDrift = -Math.min(240, y * 0.095);
      const rotDrift = Math.min(22, y * 0.012);

      if (leftStampsRef.current) {
        leftStampsRef.current.style.transform = `translate3d(0, ${slowDrift}px, 0)`;
      }
      if (rightStampsRef.current) {
        rightStampsRef.current.style.transform = `translate3d(0, ${medDrift}px, 0)`;
      }
      if (compassRef.current) {
        compassRef.current.style.transform = `translate3d(0, ${slowDrift * 0.5}px, 0) rotate(${rotDrift}deg)`;
      }
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(applyParallax);
      }
    };

    applyParallax();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{
        contain: 'strict',
        background:
          'linear-gradient(155deg, #FFF3E6 0%, #FFFBF2 28%, #F6EEFF 58%, #FFF9EB 82%, #EAFBF8 100%)',
      }}
    >
      {/* Layer 1: Living Sunrise-in-Flight Watercolor Washes (pure radial gradients, zero blur filter lag) */}
      <div
        className="passport-wash-a absolute -top-24 -left-24 h-[560px] w-[560px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(124, 58, 237, 0.16) 0%, rgba(124, 58, 237, 0.06) 42%, transparent 72%)',
        }}
      />
      <div
        className="passport-wash-b absolute -top-16 -right-24 h-[620px] w-[620px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(255, 107, 53, 0.16) 0%, rgba(255, 200, 55, 0.11) 42%, transparent 72%)',
        }}
      />
      <div
        className="passport-wash-c absolute -bottom-28 right-[14%] h-[580px] w-[580px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(46, 196, 182, 0.17) 0%, rgba(76, 29, 149, 0.06) 46%, transparent 72%)',
        }}
      />
      <div
        className="passport-wash-b absolute bottom-[18%] -left-20 h-[480px] w-[480px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(255, 200, 55, 0.16) 0%, rgba(255, 107, 53, 0.06) 45%, transparent 72%)',
        }}
      />

      {/* Layer 2: Traveler's Moleskine Dot-Grid */}
      <div
        className="absolute inset-0 opacity-[0.48]"
        style={{
          backgroundImage:
            'radial-gradient(rgba(76, 29, 149, 0.12) 1.05px, transparent 1.05px)',
          backgroundSize: '26px 26px',
        }}
      />

      {/* Layer 3: Biometric Passport Guilloché Security Waves, Meridians & Dashed Air Routes */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.65]"
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id="guillocheViolet" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#4C1D95" stopOpacity="0.06" />
            <stop offset="35%" stopColor="#4C1D95" stopOpacity="0.16" />
            <stop offset="70%" stopColor="#FF6B35" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#2EC4B6" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id="guillocheGold" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFC837" stopOpacity="0.08" />
            <stop offset="50%" stopColor="#FF6B35" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#4C1D95" stopOpacity="0.13" />
          </linearGradient>
        </defs>

        {/* Top Biometric Guilloché Interwoven Security Ribbon */}
        <g stroke="url(#guillocheViolet)" strokeWidth="1.15" fill="none">
          <path d="M -40 120 Q 180 42, 360 112 T 760 104 T 1160 126 T 1500 84" />
          <path d="M -40 132 Q 180 56, 360 124 T 760 116 T 1160 138 T 1500 96" />
          <path d="M -40 144 Q 180 70, 360 136 T 760 128 T 1160 150 T 1500 108" />
          <path d="M -40 156 Q 180 84, 360 148 T 760 140 T 1160 162 T 1500 120" />
        </g>

        {/* Counter-wave Guilloché Ribbon (Gold/Coral) */}
        <g stroke="url(#guillocheGold)" strokeWidth="1" fill="none">
          <path d="M -40 160 Q 190 218, 390 134 T 800 148 T 1200 112 T 1500 154" />
          <path d="M -40 172 Q 190 230, 390 146 T 800 160 T 1200 124 T 1500 166" />
          <path d="M -40 184 Q 190 242, 390 158 T 800 172 T 1200 136 T 1500 178" />
        </g>

        {/* Bottom Biometric Guilloché Security Ribbon */}
        <g stroke="url(#guillocheViolet)" strokeWidth="1.1" fill="none" opacity="0.85">
          <path d="M -40 760 Q 220 690, 460 768 T 940 744 T 1500 784" />
          <path d="M -40 773 Q 220 703, 460 781 T 940 757 T 1500 797" />
          <path d="M -40 786 Q 220 716, 460 794 T 940 770 T 1500 810" />
        </g>

        {/* Globe Meridian Arcs Watermark (Left & Right Flanks) */}
        <g stroke="#4C1D95" strokeOpacity="0.075" strokeWidth="1.1">
          <circle cx="1320" cy="480" r="240" />
          <ellipse cx="1320" cy="480" rx="150" ry="240" />
          <ellipse cx="1320" cy="480" rx="72" ry="240" />
          <ellipse cx="1320" cy="480" rx="240" ry="95" />
          <line x1="1080" y1="480" x2="1560" y2="480" />

          <circle cx="110" cy="640" r="190" strokeDasharray="4 6" />
          <ellipse cx="110" cy="640" rx="95" ry="190" />
        </g>

        {/* Faint Dashed European Flight Trajectories */}
        <g stroke="#4C1D95" strokeOpacity="0.14" strokeWidth="1.4" strokeDasharray="6 7">
          <path d="M 60 280 Q 420 190, 740 320 T 1380 220" />
          <path d="M 90 610 Q 520 520, 880 650 T 1390 540" />
        </g>
        {/* Tiny plane waypoint dots along background routes */}
        <circle cx="60" cy="280" r="3.5" fill="#FF6B35" fillOpacity="0.35" />
        <circle cx="1380" cy="220" r="4" fill="#4C1D95" fillOpacity="0.28" />
        <circle cx="90" cy="610" r="3.5" fill="#2EC4B6" fillOpacity="0.35" />
        <circle cx="1390" cy="540" r="4" fill="#FFC837" fillOpacity="0.45" />
      </svg>

      {/* Ornate Rotating Compass Rose Watermark (Top-Right Flank) */}
      <div
        ref={compassRef}
        className="absolute top-16 -right-14 h-60 w-60 opacity-[0.16] will-change-transform sm:top-20 sm:right-6 sm:h-72 sm:w-72"
      >
        <svg viewBox="0 0 200 200" fill="none" className="h-full w-full text-[#4C1D95]">
          <circle cx="100" cy="100" r="90" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 5" />
          <circle cx="100" cy="100" r="74" stroke="currentColor" strokeWidth="1" />
          <circle cx="100" cy="100" r="56" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 4" />
          {/* 8-point Compass Star */}
          <path d="M100 12 L111 89 L188 100 L111 111 L100 188 L89 111 L12 100 L89 89 Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.3" />
          <path d="M38 38 L94 94 L162 38 L106 94 L162 162 L106 106 L38 162 L94 106 Z" stroke="currentColor" strokeWidth="1" opacity="0.6" />
          <text x="100" y="9" textAnchor="middle" fill="currentColor" fontSize="9" fontWeight="900">N</text>
          <text x="100" y="198" textAnchor="middle" fill="currentColor" fontSize="9" fontWeight="900">S</text>
          <text x="194" y="103" textAnchor="middle" fill="currentColor" fontSize="9" fontWeight="900">E</text>
          <text x="6" y="103" textAnchor="middle" fill="currentColor" fontSize="9" fontWeight="900">W</text>
        </svg>
      </div>

      {/* Layer 4: Parallax Vintage Airport Postage Stamps & Visa Marks on Left Margin */}
      <div
        ref={leftStampsRef}
        className="absolute top-28 left-2 hidden flex-col gap-28 will-change-transform md:flex lg:left-6"
      >
        {/* WAW Postage Stamp */}
        <div className="w-28 -rotate-6 rounded-lg border-2 border-dashed border-[#4C1D95]/28 bg-white/45 p-2 opacity-[0.38] shadow-2xs">
          <div className="rounded border border-[#4C1D95]/25 px-2 py-1.5 text-center">
            <div className="font-mono text-[9px] font-black tracking-[0.2em] text-[#4C1D95]">
              POLSKA · EU
            </div>
            <div className="mt-0.5 font-mono text-lg font-black tracking-wider text-[#C84312]">
              WAW
            </div>
            <div className="font-hand text-xs font-bold text-[#4C1D95]">Warszawa ✈</div>
          </div>
        </div>

        {/* Circular SCHENGEN Visa Stamp */}
        <div className="flex h-24 w-24 rotate-12 flex-col items-center justify-center rounded-full border-[2.5px] border-double border-[#0F6B62]/35 bg-[#2EC4B6]/[0.06] text-center opacity-[0.42]">
          <span className="font-mono text-[8px] font-black tracking-[0.18em] text-[#0F6B62]">
            SCHENGEN · EU
          </span>
          <span className="my-0.5 font-mono text-sm font-black text-[#0F6B62]">KRK</span>
          <span className="font-mono text-[8px] font-extrabold text-[#0F6B62]">★ KRAKÓW ★</span>
        </div>

        {/* PRG Stamp */}
        <div className="w-26 -rotate-3 rounded-xl border-2 border-double border-[#C84312]/35 bg-[#FF6B35]/[0.05] px-2.5 py-2 text-center opacity-[0.36]">
          <div className="font-mono text-[8px] font-black tracking-[0.18em] text-[#C84312]">
            CZECHIA · EU
          </div>
          <div className="font-mono text-base font-black text-[#C84312]">PRG ✈</div>
        </div>
      </div>

      {/* Layer 4B: Parallax Vintage Airport Postage Stamps on Right Margin */}
      <div
        ref={rightStampsRef}
        className="absolute top-64 right-2 hidden flex-col items-end gap-32 will-change-transform md:flex lg:right-8"
      >
        {/* BER Stamp */}
        <div className="w-28 rotate-6 rounded-lg border-2 border-dashed border-[#C84312]/30 bg-white/45 p-2 opacity-[0.38] shadow-2xs">
          <div className="rounded border border-[#C84312]/25 px-2 py-1.5 text-center">
            <div className="font-mono text-[9px] font-black tracking-[0.18em] text-[#4C1D95]">
              DEUTSCHLAND
            </div>
            <div className="mt-0.5 font-mono text-lg font-black tracking-wider text-[#4C1D95]">
              BER
            </div>
            <div className="font-hand text-xs font-bold text-[#C84312]">Berlin ✈</div>
          </div>
        </div>

        {/* AMS Oval Visa Mark */}
        <div className="flex h-20 w-28 -rotate-8 flex-col items-center justify-center rounded-[50%] border-[2.5px] border-double border-[#4C1D95]/32 bg-[#4C1D95]/[0.05] text-center opacity-[0.38]">
          <span className="font-mono text-[8px] font-black tracking-[0.18em] text-[#4C1D95]">
            NEDERLAND
          </span>
          <span className="font-mono text-base font-black text-[#4C1D95]">AMS</span>
          <span className="font-mono text-[8px] font-bold text-[#0F6B62]">EUROPE</span>
        </div>
      </div>
    </div>
  );
});
