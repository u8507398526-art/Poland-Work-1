import React from 'react';

export const AuroraBackground = React.memo(function AuroraBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#FFFBF2]"
      style={{ contain: 'strict' }}
    >
      {/* Ultra-subtle passport dot-grid whisper (never obscures text legibility) */}
      <div
        className="absolute inset-0 opacity-[0.38]"
        style={{
          backgroundImage:
            'radial-gradient(rgba(76, 29, 149, 0.08) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* Soft warm travel-diary corner washes (pure radial gradients, zero blur filter cost) */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(640px circle at 6% 4%, rgba(76, 29, 149, 0.06) 0%, transparent 65%), radial-gradient(620px circle at 94% 12%, rgba(255, 107, 53, 0.065) 0%, transparent 62%), radial-gradient(560px circle at 84% 92%, rgba(46, 196, 182, 0.07) 0%, transparent 64%), radial-gradient(520px circle at 12% 76%, rgba(255, 200, 55, 0.08) 0%, transparent 64%)',
        }}
      />
    </div>
  );
});
