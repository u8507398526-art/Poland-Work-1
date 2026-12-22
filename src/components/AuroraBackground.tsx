import React, { useState } from 'react';
import crumpledPaperImg from '../assets/images/crumpled_yellow_stained_paper_1796143508411.jpg';

export const AuroraBackground = React.memo(function AuroraBackground() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#ECD9B4]"
      style={{ contain: 'strict' }}
    >
      {/* Warm crumpled craft paper texture */}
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
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover opacity-100"
        />
      )}

      {/* Lightweight static lavender-lilac light blooms (pure radial gradients, zero blur filter cost) */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(620px circle at 6% 4%, rgba(192,132,252,0.18) 0%, rgba(233,213,255,0.06) 45%, transparent 72%), radial-gradient(680px circle at 96% 18%, rgba(168,85,247,0.14) 0%, rgba(245,208,254,0.08) 42%, transparent 72%), radial-gradient(580px circle at 82% 96%, rgba(147,51,234,0.12) 0%, rgba(232,121,249,0.06) 40%, transparent 72%)',
        }}
      />
    </div>
  );
});
