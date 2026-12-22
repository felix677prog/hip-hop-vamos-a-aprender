import React from 'react';
import type { MascotMood } from '../types';
import type { PetConfig } from '../utils/pet';
import { resolveEyeHex } from '../utils/pet';

interface CatMascotProps {
  config: PetConfig;
  mood?: MascotMood;
  className?: string;
}

function getCoatPalette(coat: PetConfig['coat']) {
  switch (coat) {
    case 'negro':
      return {
        body: '#1f2329',
        belly: '#2b3038',
        head: '#1f2329',
        earInner: '#d48794',
        whiskers: '#cbd5e1',
        muzzle: '#2e343e',
        nose: '#e899a6',
        paws: '#2f3540',
        stripes: '#14171b',
        hasTuxedoMask: false,
        hasCalicoPatches: false,
        hasTabbyStripes: false,
      };
    case 'blanco':
      return {
        body: '#f4f2ec',
        belly: '#ffffff',
        head: '#f4f2ec',
        earInner: '#f1b5bf',
        whiskers: '#94a3b8',
        muzzle: '#ffffff',
        nose: '#f093a6',
        paws: '#ffffff',
        stripes: '#e5e0d6',
        hasTuxedoMask: false,
        hasCalicoPatches: false,
        hasTabbyStripes: false,
      };
    case 'naranja':
      return {
        body: '#dc8543',
        belly: '#f8e6d2',
        head: '#dc8543',
        earInner: '#efacb7',
        whiskers: '#f8fafc',
        muzzle: '#faeadd',
        nose: '#e88b98',
        paws: '#faeadd',
        stripes: '#b45c20',
        hasTuxedoMask: false,
        hasCalicoPatches: false,
        hasTabbyStripes: true,
      };
    case 'gris':
      return {
        body: '#6c7788',
        belly: '#b8c0cc',
        head: '#6c7788',
        earInner: '#e7a9b4',
        whiskers: '#e2e8f0',
        muzzle: '#9da7b6',
        nose: '#d47c8e',
        paws: '#b8c0cc',
        stripes: '#4b5563',
        hasTuxedoMask: false,
        hasCalicoPatches: false,
        hasTabbyStripes: true,
      };
    case 'calico':
      return {
        body: '#f5f2eb',
        belly: '#ffffff',
        head: '#f5f2eb',
        earInner: '#f0b1bc',
        whiskers: '#64748b',
        muzzle: '#ffffff',
        nose: '#ec96a6',
        paws: '#ffffff',
        stripes: '#d97736',
        hasTuxedoMask: false,
        hasCalicoPatches: true,
        hasTabbyStripes: false,
      };
    case 'tuxedo':
    default:
      return {
        body: '#1e2228',
        belly: '#f8fafc',
        head: '#1e2228',
        earInner: '#e59ea9',
        whiskers: '#e2e8f0',
        muzzle: '#f8fafc',
        nose: '#f095a4',
        paws: '#f8fafc',
        stripes: '#111418',
        hasTuxedoMask: true,
        hasCalicoPatches: false,
        hasTabbyStripes: false,
      };
  }
}

export const CatMascot: React.FC<CatMascotProps> = ({
  config,
  mood = 'wave',
  className = 'w-full h-full',
}) => {
  const c = getCoatPalette(config.coat);
  const eyes = resolveEyeHex(config.eyeColor);
  const cloth = config.outfitColor || '#1d4ed8';
  const showHappyEyes = mood === 'celebrate';
  const leftPawRaised = mood === 'wave';

  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={`Gato ${config.name}`}
    >
      {/* Tail behind body */}
      <path
        d="M142 162 C172 158, 178 130, 166 112"
        stroke={c.body}
        strokeWidth="16"
        strokeLinecap="round"
        className="cat-tail"
      />
      {config.coat === 'tuxedo' && (
        <path
          d="M168 119 C167 115, 166 112, 166 112"
          stroke="#f8fafc"
          strokeWidth="14"
          strokeLinecap="round"
        />
      )}

      {/* Ears */}
      <path d="M58 76 L46 30 L84 56 Z" fill={c.head} stroke="#111827" strokeOpacity="0.16" strokeWidth="2" strokeLinejoin="round" />
      <path d="M59 68 L53 40 L76 57 Z" fill={c.earInner} />

      <path d="M142 76 L154 30 L116 56 Z" fill={c.hasCalicoPatches ? '#242931' : c.head} stroke="#111827" strokeOpacity="0.16" strokeWidth="2" strokeLinejoin="round" />
      <path d="M141 68 L147 40 L124 57 Z" fill={c.earInner} />

      {/* Natural Body */}
      <path
        d="M54 186 C50 144, 66 118, 100 118 C134 118, 150 144, 146 186 Z"
        fill={c.body}
        stroke="#111827"
        strokeOpacity="0.14"
        strokeWidth="2"
      />

      {/* Natural chest fur patch */}
      <path
        d="M78 126 C78 158, 100 176, 100 176 C100 176, 122 158, 122 126 C115 120, 85 120, 78 126 Z"
        fill={c.belly}
      />

      {c.hasCalicoPatches && (
        <ellipse cx="128" cy="148" rx="14" ry="18" fill="#d97736" opacity="0.9" />
      )}

      {/* Outfit layers */}
      {config.outfit === 'sudadera' && (
        <g>
          {/* Hoodie torso */}
          <path
            d="M48 188 C48 142, 62 120, 100 120 C138 120, 152 142, 152 188 Z"
            fill={cloth}
            stroke="#000000"
            strokeOpacity="0.18"
            strokeWidth="2"
          />
          {/* Hood collar */}
          <path
            d="M66 119 C78 134, 122 134, 134 119 C136 126, 126 140, 100 140 C74 140, 64 126, 66 119 Z"
            fill={cloth}
            stroke="#000000"
            strokeOpacity="0.22"
            strokeWidth="2"
          />
          {/* Kangaroo pocket */}
          <path
            d="M76 164 L124 164 L130 186 L70 186 Z"
            fill="#000000"
            fillOpacity="0.14"
            stroke="#ffffff"
            strokeOpacity="0.16"
            strokeWidth="1.5"
          />
          {/* Drawstrings */}
          <path d="M89 135 L87 156" stroke="#f8fafc" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M111 135 L113 156" stroke="#f8fafc" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="87" cy="157" r="2.2" fill="#e2e8f0" />
          <circle cx="113" cy="157" r="2.2" fill="#e2e8f0" />
        </g>
      )}

      {config.outfit === 'chaqueta' && (
        <g>
          <path
            d="M48 188 C48 142, 62 120, 100 120 C138 120, 152 142, 152 188 Z"
            fill={cloth}
            stroke="#000000"
            strokeOpacity="0.18"
            strokeWidth="2"
          />
          {/* Cream varsity sleeves */}
          <path d="M48 188 C48 152, 56 134, 68 126 L73 188 Z" fill="#f1f5f9" />
          <path d="M152 188 C152 152, 144 134, 132 126 L127 188 Z" fill="#f1f5f9" />
          {/* Snap buttons */}
          <line x1="100" y1="130" x2="100" y2="186" stroke="#000000" strokeOpacity="0.22" strokeWidth="2.5" />
          <circle cx="100" cy="144" r="2.5" fill="#f8fafc" />
          <circle cx="100" cy="160" r="2.5" fill="#f8fafc" />
          <circle cx="100" cy="176" r="2.5" fill="#f8fafc" />
          {/* Varsity collar */}
          <path
            d="M72 121 C82 133, 118 133, 128 121"
            stroke="#f8fafc"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      )}

      {config.outfit === 'camiseta' && (
        <g>
          <path
            d="M50 188 C50 144, 64 122, 100 122 C136 122, 150 144, 150 188 Z"
            fill={cloth}
            stroke="#000000"
            strokeOpacity="0.16"
            strokeWidth="2"
          />
          <path
            d="M78 122 C86 134, 114 134, 122 122"
            stroke="#f8fafc"
            strokeOpacity="0.85"
            strokeWidth="3.5"
            fill="none"
            strokeLinecap="round"
          />
          <rect x="82" y="150" width="36" height="4" rx="2" fill="#f8fafc" fillOpacity="0.65" />
          <rect x="89" y="159" width="22" height="3" rx="1.5" fill="#f8fafc" fillOpacity="0.45" />
        </g>
      )}

      {config.outfit === 'bufanda' && (
        <g>
          <path
            d="M66 120 C78 135, 122 135, 134 120 C138 128, 126 144, 100 144 C74 144, 62 128, 66 120 Z"
            fill={cloth}
            stroke="#000000"
            strokeOpacity="0.18"
            strokeWidth="2"
          />
          <path
            d="M112 134 L126 134 L129 178 L113 172 Z"
            fill={cloth}
            stroke="#000000"
            strokeOpacity="0.18"
            strokeWidth="1.5"
          />
          <line x1="114" y1="162" x2="127" y2="165" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2.5" />
        </g>
      )}

      {/* Collar / chain accessory */}
      {config.accessory === 'collar' && (
        <g>
          <path
            d="M76 124 C86 140, 114 140, 124 124"
            stroke="#eab308"
            strokeWidth="4"
            strokeDasharray="4 2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="100" cy="143" r="8" fill="#eab308" stroke="#92400e" strokeWidth="1.5" />
          <text
            x="100"
            y="146.5"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            fill="#451a03"
            fontFamily="sans-serif"
          >
            H
          </text>
        </g>
      )}

      {/* Head */}
      <ellipse
        cx="100"
        cy="86"
        rx="48"
        ry="40"
        fill={c.head}
        stroke="#111827"
        strokeOpacity="0.15"
        strokeWidth="2"
      />

      {/* Tuxedo natural white blaze / mask */}
      {c.hasTuxedoMask && (
        <path
          d="M100 66 C94 82, 74 88, 72 103 C72 117, 85 125, 100 125 C115 125, 128 117, 128 103 C126 88, 106 82, 100 66 Z"
          fill="#f8fafc"
        />
      )}

      {/* Calico natural patches */}
      {c.hasCalicoPatches && (
        <>
          <path d="M56 76 C60 54, 78 46, 92 52 C86 68, 70 78, 56 76 Z" fill="#d97736" />
          <path d="M114 48 C132 50, 146 66, 146 80 C130 78, 118 66, 114 48 Z" fill="#242931" />
        </>
      )}

      {/* Tabby forehead stripes */}
      {c.hasTabbyStripes && (
        <g stroke={c.stripes} strokeWidth="3.5" strokeLinecap="round" opacity="0.65">
          <path d="M100 50 L100 62" />
          <path d="M88 53 L91 63" />
          <path d="M112 53 L109 63" />
          <path d="M55 88 L66 89" />
          <path d="M145 88 L134 89" />
        </g>
      )}

      {/* Muzzle pad */}
      {!c.hasTuxedoMask && (
        <ellipse cx="100" cy="100" rx="19" ry="13" fill={c.muzzle} opacity="0.92" />
      )}

      {/* Eyes */}
      {showHappyEyes ? (
        <g stroke={config.coat === 'negro' ? '#f8fafc' : '#111827'} strokeWidth="4" strokeLinecap="round" fill="none">
          <path d="M72 86 Q80 76 88 86" />
          <path d="M112 86 Q120 76 128 86" />
        </g>
      ) : (
        <g className="cat-eyes">
          {/* Left eye */}
          <ellipse cx="80" cy="84" rx="8.5" ry="9.5" fill={eyes.left} />
          <ellipse cx="80" cy="84" rx="4" ry="6.2" fill="#0f172a" />
          <circle cx="77" cy="80" r="2.6" fill="#ffffff" />

          {/* Right eye */}
          <ellipse cx="120" cy="84" rx="8.5" ry="9.5" fill={eyes.right} />
          <ellipse cx="120" cy="84" rx="4" ry="6.2" fill="#0f172a" />
          <circle cx="117" cy="80" r="2.6" fill="#ffffff" />
        </g>
      )}

      {/* Glasses accessory */}
      {config.accessory === 'lentes' && (
        <g stroke="#1e293b" strokeWidth="3.2" fill="#ffffff" fillOpacity="0.14">
          <circle cx="80" cy="84" r="13.5" />
          <circle cx="120" cy="84" r="13.5" />
          <line x1="93.5" y1="84" x2="106.5" y2="84" fill="none" />
          <line x1="53" y1="82" x2="66.5" y2="82" fill="none" />
          <line x1="133.5" y1="82" x2="147" y2="82" fill="none" />
        </g>
      )}

      {/* Nose & natural mouth */}
      <path d="M94 95 L106 95 L100 102 Z" fill={c.nose} />
      {mood === 'alert' ? (
        <ellipse cx="100" cy="109" rx="4.5" ry="5" fill="#1e293b" opacity="0.85" />
      ) : (
        <path
          d="M90 105 Q95 112 100 104 Q105 112 110 105"
          stroke={config.coat === 'negro' ? '#cbd5e1' : '#334155'}
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
        />
      )}

      {/* Whiskers */}
      <g stroke={c.whiskers} strokeWidth="1.9" strokeLinecap="round" opacity="0.9">
        <line x1="42" y1="92" x2="72" y2="96" />
        <line x1="40" y1="101" x2="71" y2="101" />
        <line x1="128" y1="96" x2="158" y2="92" />
        <line x1="129" y1="101" x2="160" y2="101" />
      </g>

      {/* Headphones accessory */}
      {config.accessory === 'audifonos' && (
        <g>
          <path
            d="M47 80 C47 34, 153 34, 153 80"
            stroke="#e2e8f0"
            strokeWidth="7.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M52 76 C52 38, 148 38, 148 76"
            stroke="#334155"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          <rect x="38" y="68" width="16" height="30" rx="8" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
          <rect x="146" y="68" width="16" height="30" rx="8" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
          <rect x="43" y="75" width="6" height="16" rx="3" fill={cloth} />
          <rect x="151" y="75" width="6" height="16" rx="3" fill={cloth} />
        </g>
      )}

      {/* Hip-hop Cap accessory */}
      {config.accessory === 'gorra' && (
        <g>
          <path
            d="M58 60 C62 32, 138 32, 142 60 Z"
            fill={cloth}
            stroke="#000000"
            strokeOpacity="0.22"
            strokeWidth="2"
          />
          <path
            d="M56 58 L148 58 C154 58, 160 65, 148 67 L58 64 Z"
            fill="#0f172a"
            opacity="0.88"
          />
          <circle cx="100" cy="37" r="4" fill="#f8fafc" fillOpacity="0.7" />
        </g>
      )}

      {/* Paws */}
      {leftPawRaised ? (
        <g>
          <ellipse cx="46" cy="116" rx="11" ry="13" fill={c.paws} stroke="#111827" strokeOpacity="0.16" strokeWidth="1.8" />
          <circle cx="42" cy="111" r="2.2" fill={c.earInner} />
          <circle cx="47" cy="109" r="2.2" fill={c.earInner} />
          <circle cx="51" cy="112" r="2.2" fill={c.earInner} />
          <ellipse cx="46" cy="118" rx="4" ry="3.2" fill={c.earInner} />
        </g>
      ) : (
        <ellipse cx="72" cy="182" rx="13" ry="9" fill={c.paws} stroke="#111827" strokeOpacity="0.15" strokeWidth="1.8" />
      )}
      <ellipse cx="128" cy="182" rx="13" ry="9" fill={c.paws} stroke="#111827" strokeOpacity="0.15" strokeWidth="1.8" />

      {/* Mood prop */}
      {mood === 'alert' && (
        <g>
          <circle cx="156" cy="50" r="14" fill="#f59e0b" stroke="#92400e" strokeWidth="2" />
          <line x1="156" y1="43" x2="156" y2="51" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
          <circle cx="156" cy="56" r="1.8" fill="#ffffff" />
        </g>
      )}
      {mood === 'celebrate' && (
        <g>
          <circle cx="156" cy="48" r="13" fill="#059669" />
          <path d="M150 48 L154.5 52.5 L163 43.5" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>
      )}
    </svg>
  );
};
