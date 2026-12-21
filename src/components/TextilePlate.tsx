import type { GarmentSilhouette } from '../shared/types.ts';

interface TextilePlateProps {
  silhouette: GarmentSilhouette;
  colorHex: string;
  colorName: string;
  weight: string;
  sku: string;
  compact?: boolean;
}

/**
 * Architectural studio flat-garment plate rendered on the warm stone canvas
 * for secondary catalog slots beyond the primary studio photographs.
 */
export function TextilePlate({
  silhouette,
  colorHex,
  colorName,
  weight,
  sku,
  compact = false,
}: TextilePlateProps) {
  const isDark = ['#1D1D1B', '#202224', '#263042', '#3C3D3B'].includes(colorHex.toUpperCase());
  const seamStroke = isDark ? 'rgba(250, 249, 247, 0.28)' : 'rgba(24, 24, 22, 0.24)';
  const outlineStroke = isDark ? 'rgba(250, 249, 247, 0.16)' : 'rgba(24, 24, 22, 0.22)';
  const patternId = `weave-${silhouette}-${sku.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <div className="relative h-full w-full bg-[#F2F0EC] flex flex-col justify-between overflow-hidden select-none">
      {/* Subtle architectural hairline frame */}
      {!compact && (
        <div className="flex items-center justify-between px-4 pt-4 text-[10px] font-mono tracking-wide text-[#6C6962]">
          <span>{sku}</span>
          <span>{weight}</span>
        </div>
      )}

      {/* Flat-lay garment illustration */}
      <div className="flex-1 flex items-center justify-center px-6 py-4">
        <svg
          viewBox="0 0 240 280"
          className="w-full h-full max-w-[210px] drop-shadow-[0_14px_24px_rgba(24,24,22,0.08)] transition-transform duration-300 group-hover:scale-[1.03]"
          aria-hidden="true"
        >
          <defs>
            <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse">
              <path
                d="M0 3 H6 M3 0 V6"
                stroke={isDark ? 'rgba(255,255,255,0.05)' : 'rgba(24,24,22,0.05)'}
                strokeWidth="0.6"
              />
            </pattern>
            <linearGradient id={`shade-${patternId}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity={isDark ? '0.09' : '0.18'} />
              <stop offset="50%" stopColor="#000000" stopOpacity="0" />
              <stop offset="100%" stopColor="#000000" stopOpacity={isDark ? '0.22' : '0.1'} />
            </linearGradient>
          </defs>

          {silhouette === 'oxford-shirt' && (
            <g>
              {/* Shirt body & sleeves */}
              <path
                d="M84 44 L50 60 L14 148 L44 162 L64 112 L64 242 Q120 256 176 242 L176 112 L196 162 L226 148 L190 60 L156 44 L120 56 Z"
                fill={colorHex}
                stroke={outlineStroke}
                strokeWidth="1.4"
              />
              <path
                d="M84 44 L50 60 L14 148 L44 162 L64 112 L64 242 Q120 256 176 242 L176 112 L196 162 L226 148 L190 60 L156 44 L120 56 Z"
                fill={`url(#${patternId})`}
              />
              <path
                d="M84 44 L50 60 L14 148 L44 162 L64 112 L64 242 Q120 256 176 242 L176 112 L196 162 L226 148 L190 60 L156 44 L120 56 Z"
                fill={`url(#shade-${patternId})`}
              />
              {/* Collar & placket */}
              <path d="M90 36 L120 56 L150 36 L142 62 L120 54 L98 62 Z" fill={colorHex} stroke={seamStroke} strokeWidth="1.2" />
              <line x1="120" y1="56" x2="120" y2="249" stroke={seamStroke} strokeWidth="1.1" />
              <rect x="115" y="56" width="10" height="193" fill="none" stroke={seamStroke} strokeWidth="0.8" />
              {/* Chest pocket */}
              <path d="M138 102 H164 V130 L151 137 L138 130 Z" fill="none" stroke={seamStroke} strokeWidth="1.1" />
              {/* Cuffs */}
              <line x1="19" y1="136" x2="49" y2="150" stroke={seamStroke} strokeWidth="1" />
              <line x1="221" y1="136" x2="191" y2="150" stroke={seamStroke} strokeWidth="1" />
              {/* Buttons */}
              {[76, 104, 132, 160, 188, 216].map((y) => (
                <circle key={y} cx="120" cy={y} r="2.2" fill="#F2F0EC" stroke={seamStroke} strokeWidth="0.7" />
              ))}
            </g>
          )}

          {silhouette === 'fleece-hoodie' && (
            <g>
              {/* Main hoodie silhouette */}
              <path
                d="M84 62 Q120 46 156 62 L192 80 L216 178 L186 186 L170 118 L170 232 H70 L70 118 L54 186 L24 178 L48 80 Z"
                fill={colorHex}
                stroke={outlineStroke}
                strokeWidth="1.4"
              />
              <path
                d="M84 62 Q120 46 156 62 L192 80 L216 178 L186 186 L170 118 L170 232 H70 L70 118 L54 186 L24 178 L48 80 Z"
                fill={`url(#${patternId})`}
              />
              <path
                d="M84 62 Q120 46 156 62 L192 80 L216 178 L186 186 L170 118 L170 232 H70 L70 118 L54 186 L24 178 L48 80 Z"
                fill={`url(#shade-${patternId})`}
              />
              {/* Structured double hood */}
              <path
                d="M82 64 Q80 18 120 18 Q160 18 158 64 Q120 82 82 64 Z"
                fill={colorHex}
                stroke={seamStroke}
                strokeWidth="1.2"
              />
              <path
                d="M94 62 Q96 34 120 34 Q144 34 146 62 Q120 74 94 62 Z"
                fill="none"
                stroke={seamStroke}
                strokeWidth="1"
              />
              {/* Ribbed hem & cuffs */}
              <rect x="70" y="216" width="100" height="16" fill="none" stroke={seamStroke} strokeWidth="1.1" />
              <line x1="27" y1="168" x2="56" y2="175" stroke={seamStroke} strokeWidth="1.1" />
              <line x1="213" y1="168" x2="184" y2="175" stroke={seamStroke} strokeWidth="1.1" />
              {/* Side seam welt lines */}
              <line x1="88" y1="158" x2="78" y2="208" stroke={seamStroke} strokeWidth="1.1" />
              <line x1="152" y1="158" x2="162" y2="208" stroke={seamStroke} strokeWidth="1.1" />
              {/* Minimalist tonal cords */}
              <path d="M111 72 V114" stroke={seamStroke} strokeWidth="1.5" strokeLinecap="round" />
              <path d="M129 72 V114" stroke={seamStroke} strokeWidth="1.5" strokeLinecap="round" />
            </g>
          )}

          {silhouette === 'merino-jacket' && (
            <g>
              {/* Structured overshirt jacket */}
              <path
                d="M82 44 L44 62 L22 184 L54 190 L66 112 L66 244 H174 L174 112 L186 190 L218 184 L196 62 L158 44 L120 58 Z"
                fill={colorHex}
                stroke={outlineStroke}
                strokeWidth="1.4"
              />
              <path
                d="M82 44 L44 62 L22 184 L54 190 L66 112 L66 244 H174 L174 112 L186 190 L218 184 L196 62 L158 44 L120 58 Z"
                fill={`url(#${patternId})`}
              />
              <path
                d="M82 44 L44 62 L22 184 L54 190 L66 112 L66 244 H174 L174 112 L186 190 L218 184 L196 62 L158 44 L120 58 Z"
                fill={`url(#shade-${patternId})`}
              />
              {/* Crisp jacket collar */}
              <path
                d="M82 44 L120 58 L158 44 L148 76 L120 62 L92 76 Z"
                fill={colorHex}
                stroke={seamStroke}
                strokeWidth="1.2"
              />
              {/* Concealed placket */}
              <line x1="120" y1="62" x2="120" y2="244" stroke={seamStroke} strokeWidth="1.3" />
              <line x1="112" y1="66" x2="112" y2="244" stroke={seamStroke} strokeWidth="0.7" strokeDasharray="3 3" />
              {/* Patch pockets */}
              <rect x="78" y="102" width="26" height="32" rx="1" fill="none" stroke={seamStroke} strokeWidth="1.1" />
              <rect x="136" y="102" width="26" height="32" rx="1" fill="none" stroke={seamStroke} strokeWidth="1.1" />
              <rect x="78" y="176" width="28" height="44" rx="1" fill="none" stroke={seamStroke} strokeWidth="1.1" />
              <rect x="134" y="176" width="28" height="44" rx="1" fill="none" stroke={seamStroke} strokeWidth="1.1" />
              {/* Sleeve cuffs */}
              <line x1="25" y1="168" x2="56" y2="174" stroke={seamStroke} strokeWidth="1.1" />
              <line x1="215" y1="168" x2="184" y2="174" stroke={seamStroke} strokeWidth="1.1" />
            </g>
          )}

          {silhouette === 'jersey-tee' && (
            <g>
              {/* Relaxed boxy heavy jersey tee */}
              <path
                d="M84 48 L42 66 L16 122 L52 140 L68 106 L68 238 H172 L172 106 L188 140 L224 122 L198 66 L156 48 Q120 74 84 48 Z"
                fill={colorHex}
                stroke={outlineStroke}
                strokeWidth="1.4"
              />
              <path
                d="M84 48 L42 66 L16 122 L52 140 L68 106 L68 238 H172 L172 106 L188 140 L224 122 L198 66 L156 48 Q120 74 84 48 Z"
                fill={`url(#${patternId})`}
              />
              <path
                d="M84 48 L42 66 L16 122 L52 140 L68 106 L68 238 H172 L172 106 L188 140 L224 122 L198 66 L156 48 Q120 74 84 48 Z"
                fill={`url(#shade-${patternId})`}
              />
              {/* Snug ribbed crewneck */}
              <path
                d="M86 48 Q120 82 154 48"
                fill="none"
                stroke={seamStroke}
                strokeWidth="6"
                strokeOpacity="0.55"
              />
              <path
                d="M86 48 Q120 74 154 48"
                fill="none"
                stroke={seamStroke}
                strokeWidth="1.2"
              />
              {/* Blind hem stitches */}
              <line x1="68" y1="226" x2="172" y2="226" stroke={seamStroke} strokeWidth="0.9" strokeDasharray="3 3" />
              <line x1="21" y1="112" x2="56" y2="130" stroke={seamStroke} strokeWidth="0.9" strokeDasharray="3 3" />
              <line x1="219" y1="112" x2="184" y2="130" stroke={seamStroke} strokeWidth="0.9" strokeDasharray="3 3" />
            </g>
          )}

          {silhouette === 'tapered-joggers' && (
            <g>
              {/* Tapered athletic joggers */}
              <path
                d="M72 34 H168 L178 134 L164 248 H134 L120 112 L106 248 H76 L62 134 Z"
                fill={colorHex}
                stroke={outlineStroke}
                strokeWidth="1.4"
              />
              <path
                d="M72 34 H168 L178 134 L164 248 H134 L120 112 L106 248 H76 L62 134 Z"
                fill={`url(#${patternId})`}
              />
              <path
                d="M72 34 H168 L178 134 L164 248 H134 L120 112 L106 248 H76 L62 134 Z"
                fill={`url(#shade-${patternId})`}
              />
              {/* Waistband */}
              <rect x="72" y="34" width="96" height="18" fill="none" stroke={seamStroke} strokeWidth="1.2" />
              <path d="M114 52 V74 M126 52 V74" stroke={seamStroke} strokeWidth="1.2" strokeLinecap="round" />
              {/* Zipped pockets & articulated knee seams */}
              <line x1="78" y1="68" x2="88" y2="108" stroke={seamStroke} strokeWidth="1.3" />
              <line x1="162" y1="68" x2="152" y2="108" stroke={seamStroke} strokeWidth="1.3" />
              <path d="M68 156 Q88 152 108 158" fill="none" stroke={seamStroke} strokeWidth="0.9" strokeDasharray="3 3" />
              <path d="M172 156 Q152 152 132 158" fill="none" stroke={seamStroke} strokeWidth="0.9" strokeDasharray="3 3" />
              {/* Ankle cuffs */}
              <rect x="76" y="236" width="30" height="12" fill="none" stroke={seamStroke} strokeWidth="1.1" />
              <rect x="134" y="236" width="30" height="12" fill="none" stroke={seamStroke} strokeWidth="1.1" />
            </g>
          )}

          {silhouette === 'custom-piece' && (
            <g>
              {/* Architectural textile swatch plate */}
              <rect
                x="44"
                y="48"
                width="152"
                height="184"
                fill={colorHex}
                stroke={outlineStroke}
                strokeWidth="1.4"
              />
              <rect x="44" y="48" width="152" height="184" fill={`url(#${patternId})`} />
              <rect x="44" y="48" width="152" height="184" fill={`url(#shade-${patternId})`} />
              {/* Inner hairline border simulating tailored swatch card */}
              <rect
                x="56"
                y="60"
                width="128"
                height="160"
                fill="none"
                stroke={seamStroke}
                strokeWidth="0.9"
                strokeDasharray="3 3"
              />
              {/* Subtle minimalist hanger/atelier diamond mark */}
              <path
                d="M120 118 L140 140 L120 162 L100 140 Z"
                fill="none"
                stroke={seamStroke}
                strokeWidth="1.2"
              />
              <circle cx="120" cy="140" r="3" fill={seamStroke} />
            </g>
          )}
        </svg>
      </div>

      {/* Subtle fabric swatch footer */}
      {!compact && (
        <div className="flex items-center justify-between px-4 pb-4 text-[11px] text-[#52504A]">
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 border border-[#181816]/20"
              style={{ backgroundColor: colorHex }}
              aria-hidden="true"
            />
            <span>{colorName}</span>
          </div>
          <span className="text-[#6C6962]">Studio Plate</span>
        </div>
      )}
    </div>
  );
}
