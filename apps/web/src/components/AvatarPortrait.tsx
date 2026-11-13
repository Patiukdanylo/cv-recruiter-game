import { CLOTH_COLORS, HAIR_COLORS, SKINS, type Avatar } from '@cv/shared';

type Props = { avatar: Avatar; size?: number; /** Head and shoulders only (leaderboards). */ bust?: boolean; className?: string };

/** The character as a flat drawing: wardrobe preview without 3D, leaderboard faces, hire-card faces. */
export function AvatarPortrait({ avatar: a, size = 120, bust = false, className }: Props) {
  const skin = SKINS[a.skin] ?? SKINS[0];
  const hair = HAIR_COLORS[a.hairColor] ?? HAIR_COLORS[0];
  const top = CLOTH_COLORS[a.topColor] ?? CLOTH_COLORS[0];
  const bottom = CLOTH_COLORS[a.bottomColor] ?? CLOTH_COLORS[0];
  const long = a.top === 'hoodie' || a.top === 'shirt' || a.top === 'blazer';
  const view = bust ? '10 0 100 100' : '0 0 120 200';
  const eyeRy = a.face === 'surprised' ? 4.5 : a.face === 'focused' ? 1.6 : 3.2;
  return (
    <svg
      viewBox={view}
      width={size}
      height={bust ? size : (size * 200) / 120}
      className={className}
      role="img"
      aria-label="Character"
    >
      {/* Legs */}
      {!bust && (
        <g>
          <rect x="40" y="128" width="17" height="58" rx="7" fill={a.bottom === 'shorts' ? skin : bottom} />
          <rect x="63" y="128" width="17" height="58" rx="7" fill={a.bottom === 'shorts' ? skin : bottom} />
          <rect x="37" y="120" width="46" height={a.bottom === 'shorts' ? 30 : 22} rx="8" fill={bottom} />
          <rect x="36" y="184" width="22" height="10" rx="5" fill="#2A2B2E" />
          <rect x="62" y="184" width="22" height="10" rx="5" fill="#2A2B2E" />
        </g>
      )}
      {/* Arms */}
      <rect x="24" y="78" width="14" height="50" rx="7" fill={long ? top : skin} />
      <rect x="82" y="78" width="14" height="50" rx="7" fill={long ? top : skin} />
      {!long && <rect x="23" y="76" width="16" height="16" rx="7" fill={top} />}
      {!long && <rect x="81" y="76" width="16" height="16" rx="7" fill={top} />}
      <circle cx="31" cy="130" r="7" fill={skin} />
      <circle cx="89" cy="130" r="7" fill={skin} />
      {/* Torso */}
      <rect x="34" y="72" width="52" height="58" rx="16" fill={top} />
      {a.top === 'blazer' && (
        <g>
          <path d="M53 74 L60 112 L67 74 Z" fill="#FFFFFF" />
          <path d="M50 74 L58 98 L52 100 Z" fill="rgba(0,0,0,.18)" />
          <path d="M70 74 L62 98 L68 100 Z" fill="rgba(0,0,0,.18)" />
        </g>
      )}
      {(a.top === 'shirt' || a.top === 'polo') && (
        <g>
          <path d="M50 72 L60 82 L56 88 Z" fill={a.top === 'shirt' ? '#FFFFFF' : top} stroke="rgba(0,0,0,.15)" />
          <path d="M70 72 L60 82 L64 88 Z" fill={a.top === 'shirt' ? '#FFFFFF' : top} stroke="rgba(0,0,0,.15)" />
        </g>
      )}
      {a.top === 'hoodie' && (
        <g>
          <path d="M44 74 Q60 90 76 74" stroke="rgba(0,0,0,.2)" strokeWidth="5" fill="none" />
          <rect x="46" y="108" width="28" height="12" rx="5" fill="rgba(0,0,0,.12)" />
        </g>
      )}
      {a.extra === 'tie' && <path d="M57 78 L63 78 L65 110 L60 116 L55 110 Z" fill="#C2442D" />}
      {/* Neck + head */}
      <rect x="54" y="62" width="12" height="14" rx="4" fill={skin} />
      <ellipse cx="60" cy="42" rx="26" ry="27" fill={skin} />
      <circle cx="34" cy="44" r="5" fill={skin} />
      <circle cx="86" cy="44" r="5" fill={skin} />
      {/* Hair */}
      {a.hair === 'buzz' && <path d="M35 36 Q60 8 85 36 Q80 22 60 18 Q40 22 35 36 Z" fill={hair} />}
      {(a.hair === 'short' || a.hair === 'quiff') && <path d="M33 40 Q34 12 60 14 Q86 12 87 40 Q80 26 60 24 Q42 26 33 40 Z" fill={hair} />}
      {a.hair === 'quiff' && <ellipse cx="62" cy="14" rx="16" ry="8" fill={hair} />}
      {(a.hair === 'bob' || a.hair === 'long') && (
        <path
          d={a.hair === 'bob' ? 'M31 58 Q28 12 60 13 Q92 12 89 58 L82 58 Q84 30 60 26 Q36 30 38 58 Z' : 'M29 84 Q26 12 60 13 Q94 12 91 84 L82 84 Q84 30 60 26 Q36 30 38 84 Z'}
          fill={hair}
        />
      )}
      {a.hair === 'bun' && (
        <g>
          <circle cx="60" cy="10" r="10" fill={hair} />
          <path d="M33 40 Q34 14 60 15 Q86 14 87 40 Q80 26 60 24 Q42 26 33 40 Z" fill={hair} />
        </g>
      )}
      {a.hair === 'curly' &&
        [30, 40, 50, 60, 70, 80, 90].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 22 : 28} r="11" fill={hair} />)}
      {/* Face */}
      <ellipse cx="50" cy="44" rx="3.2" ry={eyeRy} fill="#1B1C1F" />
      <ellipse cx="70" cy="44" rx="3.2" ry={eyeRy} fill="#1B1C1F" />
      <circle cx="44" cy="53" r="4" fill="#F29B9B" opacity=".6" />
      <circle cx="76" cy="53" r="4" fill="#F29B9B" opacity=".6" />
      {a.face === 'smile' && <path d="M52 55 Q60 62 68 55" stroke="#7A2E2E" strokeWidth="2.6" fill="none" strokeLinecap="round" />}
      {a.face === 'grin' && <path d="M50 54 Q60 66 70 54 Z" fill="#7A2E2E" />}
      {a.face === 'focused' && <path d="M54 57 L66 57" stroke="#7A2E2E" strokeWidth="2.6" strokeLinecap="round" />}
      {a.face === 'surprised' && <circle cx="60" cy="58" r="3.6" fill="#7A2E2E" />}
      {/* Extras */}
      {a.extra === 'glasses' && (
        <g stroke="#1B1C1F" strokeWidth="2" fill="none">
          <circle cx="50" cy="44" r="7" />
          <circle cx="70" cy="44" r="7" />
          <path d="M57 44 L63 44" />
        </g>
      )}
      {a.extra === 'sunglasses' && (
        <g fill="#0B0C0F">
          <rect x="40" y="38" width="17" height="11" rx="4" />
          <rect x="63" y="38" width="17" height="11" rx="4" />
          <rect x="56" y="40" width="8" height="3" />
        </g>
      )}
      {a.extra === 'cap' && (
        <g fill={top}>
          <path d="M33 32 Q36 10 60 10 Q84 10 87 32 Z" />
          <rect x="54" y="27" width="40" height="7" rx="3.5" />
        </g>
      )}
      {a.extra === 'headphones' && (
        <g>
          <path d="M32 42 Q32 8 60 8 Q88 8 88 42" stroke="#1B1C1F" strokeWidth="4" fill="none" />
          <rect x="26" y="36" width="10" height="18" rx="4" fill="#2D5BFF" />
          <rect x="84" y="36" width="10" height="18" rx="4" fill="#2D5BFF" />
        </g>
      )}
    </svg>
  );
}
