import React from 'react';

/* The Commission's seal: a graticule globe and a survey benchmark inside a lettered ring. */
export default function Seal({ size = 64 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" focusable="false" className="cs-seal">
      <defs>
        <path id="cs-ring" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" />
      </defs>
      <circle cx="60" cy="60" r="58" fill="#0b2341" />
      <circle cx="60" cy="60" r="55" fill="none" stroke="#c9a227" strokeWidth="1.5" />
      <circle cx="60" cy="60" r="37" fill="none" stroke="#c9a227" strokeWidth="1.2" />
      <text fill="#ffffff" fontSize="9.2" fontFamily="Arial, Helvetica, sans-serif" fontWeight="700" letterSpacing="1.6">
        <textPath href="#cs-ring" startOffset="0">COMMISSION FOR THE SURVEY OF THE EARTH ·</textPath>
      </text>
      <g fill="none" stroke="#ffffff" strokeWidth="1.1" opacity="0.9">
        <circle cx="60" cy="60" r="28" />
        <ellipse cx="60" cy="60" rx="12" ry="28" />
        <line x1="60" y1="32" x2="60" y2="88" />
        <line x1="32" y1="60" x2="88" y2="60" />
        <path d="M36 46 Q60 40 84 46" />
        <path d="M36 74 Q60 80 84 74" />
      </g>
      <path d="M60 49 L70 67 L50 67 Z" fill="#c9a227" stroke="#0b2341" strokeWidth="1.2" />
    </svg>
  );
}
