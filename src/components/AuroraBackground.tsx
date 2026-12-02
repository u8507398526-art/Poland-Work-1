import { useState } from 'react';
import crumpledPaperImg from '../assets/images/crumpled_yellow_stained_paper_1796143508411.jpg';

export function AuroraBackground() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#ECD9B4]"
    >
      {/* Vivid, heavily crumpled craft paper with golden-yellow stains */}
      {imgFailed ? (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 22% 28%, rgba(234,179,8,0.34) 0%, transparent 45%), radial-gradient(circle at 76% 64%, rgba(217,119,6,0.28) 0%, transparent 50%), linear-gradient(128deg, rgba(180,130,60,0.25) 0%, rgba(248,236,208,0.5) 36%, rgba(168,85,247,0.08) 65%, rgba(243,225,186,0.6) 100%)',
          }}
        />
      ) : (
        <img
          src={crumpledPaperImg}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover opacity-100 contrast-[1.12] saturate-[1.1]"
        />
      )}

      {/* Subtle lavender-lilac light blooms drifting over the crumpled paper */}
      <div
        className="aurora-blob-a absolute -top-28 -left-24 h-[520px] w-[520px] rounded-full blur-[110px] mix-blend-multiply"
        style={{
          background:
            'radial-gradient(circle, rgba(192,132,252,0.28) 0%, rgba(233,213,255,0.12) 55%, rgba(243,229,200,0) 78%)',
        }}
      />

      <div
        className="aurora-blob-b absolute top-12 -right-28 h-[580px] w-[580px] rounded-full blur-[125px] mix-blend-multiply"
        style={{
          background:
            'radial-gradient(circle, rgba(168,85,247,0.2) 0%, rgba(245,208,254,0.18) 50%, rgba(243,229,200,0) 78%)',
        }}
      />

      <div
        className="aurora-blob-a absolute -bottom-32 right-[12%] h-[500px] w-[500px] rounded-full blur-[130px] mix-blend-multiply"
        style={{
          animationDelay: '-8s',
          background:
            'radial-gradient(circle, rgba(147,51,234,0.16) 0%, rgba(232,121,249,0.14) 48%, rgba(243,229,200,0) 78%)',
        }}
      />
    </div>
  );
}
