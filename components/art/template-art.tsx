import type { Template } from '@/lib/templates';

function Gulmohar({ p, id }: { p: Template['palette']; id: string }) {
  return (
    <>
      <defs>
        <pattern id={`${id}-jaali`} width="34" height="34" patternUnits="userSpaceOnUse">
          <path d="M17 0L34 17L17 34L0 17Z" fill="none" stroke={p.accent2} strokeWidth="0.7" opacity="0.55" />
          <circle cx="17" cy="17" r="2.2" fill={p.accent2} opacity="0.5" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="480" height="640" fill={p.bg} />
      <path d="M40 640V274C40 164 130 76 240 76s200 88 200 198v366" fill={p.surface} stroke={p.accent} strokeWidth="1.4" />
      <path d="M58 640V278C58 176 140 94 240 94s182 82 182 184v362" fill={`url(#${id}-jaali)`} opacity="0.18" />
      <path d="M76 640V282C76 188 150 112 240 112s164 76 164 170v358" fill="none" stroke={p.line} strokeWidth="1" />
      <circle cx="240" cy="228" r="64" fill={p.glow} opacity="0.65" />
      <circle cx="240" cy="228" r="45" fill={p.accent2} opacity="0.18" />
      {[0, 72, 144, 216, 288].map((angle) => (
        <ellipse
          key={angle}
          cx={240 + Math.cos((angle * Math.PI) / 180) * 32}
          cy={228 + Math.sin((angle * Math.PI) / 180) * 32}
          rx="19"
          ry="12"
          fill={p.accent}
          opacity="0.82"
          transform={`rotate(${angle + 20} ${240 + Math.cos((angle * Math.PI) / 180) * 32} ${228 + Math.sin((angle * Math.PI) / 180) * 32})`}
        />
      ))}
      <circle cx="240" cy="228" r="10" fill={p.accent2} />
      {[
        [116, 220, -26],
        [364, 220, 26],
        [92, 390, -8],
        [390, 390, 8]
      ].map(([x, y, rotate], index) => (
        <g key={index} transform={`translate(${x} ${y}) rotate(${rotate})`}>
          <ellipse cx="0" cy="-18" rx="13" ry="20" fill={p.accent} opacity="0.9" />
          <ellipse cx="17" cy="-6" rx="13" ry="20" fill={p.accent} opacity="0.75" transform="rotate(72 17 -6)" />
          <ellipse cx="11" cy="15" rx="13" ry="20" fill={p.accent} opacity="0.85" transform="rotate(144 11 15)" />
          <ellipse cx="-11" cy="15" rx="13" ry="20" fill={p.accent} opacity="0.7" transform="rotate(216 -11 15)" />
          <ellipse cx="-17" cy="-6" rx="13" ry="20" fill={p.accent} opacity="0.8" transform="rotate(288 -17 -6)" />
          <circle cx="0" cy="0" r="6" fill={p.accent2} />
        </g>
      ))}
      <path d="M104 338c18-38 31-64 66-84M368 338c-12-30-24-50-46-66" fill="none" stroke={p.accent2} strokeWidth="1.1" opacity="0.7" />
      {[
        [148, 312],
        [139, 328],
        [160, 294],
        [332, 306],
        [342, 322],
        [320, 286]
      ].map(([cx, cy], index) => (
        <ellipse key={index} cx={cx} cy={cy} rx="8" ry="3.5" fill={p.accent2} opacity="0.55" transform={`rotate(${index % 2 ? 30 : -30} ${cx} ${cy})`} />
      ))}
      <path d="M92 526h296" stroke={p.accent} strokeWidth="0.8" opacity="0.5" />
      <path d="M226 526l14-14 14 14-14 14z" fill={p.accent2} opacity="0.8" />
      <path d="M60 600h360" stroke={p.line} strokeWidth="0.8" />
      <circle cx="74" cy="84" r="5" fill={p.accent} opacity="0.55" />
      <circle cx="407" cy="112" r="3" fill={p.accent2} opacity="0.8" />
      <path d="M402 60l8 16-8 16-8-16z" fill="none" stroke={p.accent2} strokeWidth="0.9" opacity="0.7" />
    </>
  );
}

function Noor({ p, id }: { p: Template['palette']; id: string }) {
  const star = 'M0 -52L12 -12L52 0L12 12L0 52L-12 12L-52 0L-12 -12Z';
  return (
    <>
      <defs>
        <pattern id={`${id}-grid`} width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M20 0L40 20L20 40L0 20Z" fill="none" stroke={p.accent2} strokeWidth="0.55" opacity="0.55" />
          <path d="M0 0L40 40M40 0L0 40" stroke={p.accent2} strokeWidth="0.35" opacity="0.28" />
        </pattern>
        <linearGradient id={`${id}-night`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.deep} />
          <stop offset="100%" stopColor={p.accent} />
        </linearGradient>
      </defs>
      <rect width="480" height="640" fill={p.bg} />
      <rect x="0" y="0" width="480" height="356" fill={`url(#${id}-night)`} />
      <rect x="0" y="0" width="480" height="356" fill={`url(#${id}-grid)`} opacity="0.42" />
      <path d="M46 356V216C46 130 118 54 240 54s194 76 194 162v140" fill="none" stroke={p.accent2} strokeWidth="1.1" opacity="0.75" />
      <path d="M64 356V220C64 144 128 78 240 78s176 66 176 142v136" fill="none" stroke={p.accent2} strokeWidth="0.5" opacity="0.5" />
      <g transform="translate(240 180)" fill={p.accent2}>
        <path d={star} opacity="0.95" />
        <circle r="19" fill={p.deep} />
        <path d={star} transform="scale(0.42)" fill={p.glow} opacity="0.9" />
      </g>
      <g stroke={p.accent2} strokeWidth="0.8" opacity="0.5" fill="none">
        <path d="M108 180h-48M108 180v-48M372 180h48M372 180v-48" />
        <circle cx="70" cy="180" r="3" />
        <circle cx="410" cy="180" r="3" />
      </g>
      <path d="M0 356h480" stroke={p.accent2} strokeWidth="1" />
      <rect x="0" y="356" width="480" height="284" fill={p.surface} />
      <rect x="28" y="384" width="424" height="228" fill="none" stroke={p.accent2} strokeWidth="0.7" opacity="0.55" />
      <path d="M40 396h400M40 600h400" stroke={p.line} strokeWidth="0.7" />
      <g fill={p.accent2} opacity="0.7">
        {[70, 150, 230, 290, 370, 410].map((x) => (
          <path key={x} d="M0 -7L7 0L0 7L-7 0Z" transform={`translate(${x} 604)`} />
        ))}
      </g>
      <g transform="translate(240 486)" opacity="0.6">
        <path d={star} fill="none" stroke={p.accent2} strokeWidth="0.8" transform="scale(1.4)" />
        <circle r="4" fill={p.accent2} />
      </g>
      <circle cx="70" cy="64" r="2" fill={p.glow} opacity="0.8" />
      <circle cx="414" cy="110" r="1.6" fill={p.glow} opacity="0.7" />
      <circle cx="382" cy="52" r="1.2" fill={p.glow} opacity="0.9" />
      <circle cx="96" cy="304" r="1.4" fill={p.glow} opacity="0.6" />
    </>
  );
}

function Saanjh({ p }: { p: Template['palette'] }) {
  return (
    <>
      <rect width="480" height="640" fill={p.bg} />
      <circle cx="240" cy="320" r="142" fill={p.glow} opacity="0.7" />
      <path d="M78 640V338c0-89 72-162 162-162s162 73 162 162v302" fill="none" stroke={p.accent} strokeWidth="1.2" opacity="0.55" />
      <path d="M112 640V342c0-71 57-128 128-128s128 57 128 128v298" fill="none" stroke={p.accent2} strokeWidth="0.8" opacity="0.65" />
      <circle cx="240" cy="342" r="76" fill={p.accent2} opacity="0.28" />
      <circle cx="240" cy="342" r="54" fill={p.accent2} opacity="0.38" />
      <path d="M26 514c76-44 160-44 214-10s118 40 214-4" fill="none" stroke={p.accent} strokeWidth="1" opacity="0.4" />
      <path d="M26 540c76-44 160-44 214-10s118 40 214-4" fill="none" stroke={p.accent} strokeWidth="0.7" opacity="0.25" />
      <g stroke={p.accent} strokeWidth="1.1" fill="none" opacity="0.8">
        <path d="M94 538c-18-58-4-108 30-148" />
        <path d="M388 546c14-46 4-92-24-126" />
      </g>
      {[
        [122, 402, -32],
        [105, 450, -50],
        [88, 500, -34],
        [360, 424, 38],
        [376, 470, 52],
        [392, 512, 35]
      ].map(([cx, cy, rot], i) => (
        <g key={i} transform={`translate(${cx} ${cy}) rotate(${rot})`}>
          <ellipse cx="0" cy="0" rx="9" ry="20" fill={p.accent} opacity="0.4" />
          <path d="M0 0v44" stroke={p.accent} strokeWidth="0.7" opacity="0.4" />
        </g>
      ))}
      <path d="M186 438c18-16 36-24 54-24s36 8 54 24" fill="none" stroke={p.accent} strokeWidth="1" opacity="0.55" />
      <path d="M200 454c14-10 27-15 40-15s26 5 40 15" fill="none" stroke={p.accent} strokeWidth="0.8" opacity="0.4" />
      <g fill={p.accent} opacity="0.55">
        <circle cx="70" cy="150" r="2.4" />
        <circle cx="406" cy="192" r="2" />
        <circle cx="354" cy="104" r="1.4" />
        <path d="M240 74l6 14-6 14-6-14z" opacity="0.6" />
      </g>
      <path d="M60 610h360" stroke={p.accent} strokeWidth="0.8" opacity="0.35" />
      <path d="M228 610l12-10 12 10-12 10z" fill={p.accent2} opacity="0.7" />
    </>
  );
}

function Mango({ p }: { p: Template['palette'] }) {
  return (
    <>
      <rect width="480" height="640" fill={p.bg} />
      <path d="M0 0h480v640H0z" fill="none" />
      <g opacity="0.9">
        <path d="M312 -30c98 8 172 82 180 180-92 22-168-31-180-126z" fill={p.accent2} />
        <path d="M352 60c40 8 72 40 84 84-44 2-80-28-84-68z" fill={p.bg} opacity="0.35" />
      </g>
      <circle cx="84" cy="554" r="84" fill={p.accent} opacity="0.94" />
      <path d="M84 470c-4-22 8-38 26-46" fill="none" stroke={p.deep} strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="118" cy="430" rx="20" ry="9" fill={p.accent2} transform="rotate(-28 118 430)" />
      <g transform="translate(394 386) rotate(14)">
        <ellipse cx="0" cy="0" rx="52" ry="64" fill={p.accent} />
        <path d="M-6 -58c-8-20 2-34 16-42" fill="none" stroke={p.deep} strokeWidth="2.5" strokeLinecap="round" />
        <ellipse cx="22" cy="-92" rx="19" ry="8" fill={p.accent2} transform="rotate(-30 22 -92)" />
      </g>
      <g stroke={p.ink} strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.8">
        <path d="M42 110c18-24 44-24 62 0" />
        <path d="M30 132c18-24 44-24 62 0" opacity="0.45" />
        <path d="M204 596c20-28 54-28 74 0" />
      </g>
      <g fill={p.ink} opacity="0.85">
        <circle cx="44" cy="252" r="4" />
        <circle cx="404" cy="266" r="3" />
        <circle cx="326" cy="544" r="4" />
        <path d="M440 92l10 20-10 20-10-20z" />
      </g>
      {[
        [160, 64, p.accent],
        [288, 548, p.accent2],
        [70, 380, p.accent],
        [420, 480, p.accent2],
        [232, 40, p.accent2]
      ].map(([x, y, color], i) => (
        <rect key={i} x={Number(x)} y={Number(y)} width={i % 2 ? 10 : 16} height={i % 2 ? 10 : 4} fill={String(color)} transform={`rotate(${i * 32} ${x} ${y})`} opacity="0.8" />
      ))}
      <path d="M24 470h128M24 482h96" stroke={p.ink} strokeWidth="1" opacity="0.25" />
      <rect x="0" y="618" width="480" height="22" fill={p.accent2} opacity="0.9" />
      <rect x="0" y="618" width="480" height="22" fill={p.bg} opacity="0.35" />
      <path d="M0 628h480" stroke={p.ink} strokeWidth="1.2" strokeDasharray="14 10" opacity="0.35" />
    </>
  );
}

function Moon({ p }: { p: Template['palette'] }) {
  return (
    <>
      <rect width="480" height="640" fill={p.bg} />
      <circle cx="336" cy="192" r="128" fill={p.accent} opacity="0.92" />
      <circle cx="382" cy="158" r="108" fill={p.bg} />
      <circle cx="336" cy="192" r="128" fill="none" stroke={p.accent2} strokeWidth="0.7" opacity="0.6" />
      <g fill={p.accent2}>
        <circle cx="128" cy="108" r="2.4" opacity="0.8" />
        <circle cx="190" cy="70" r="1.4" opacity="0.6" />
        <circle cx="420" cy="320" r="2" opacity="0.55" />
        <circle cx="78" cy="276" r="1.6" opacity="0.7" />
        <path d="M238 140l6 14-6 14-6-14z" opacity="0.6" />
        <path d="M434 84l5 11-5 11-5-11z" opacity="0.7" />
      </g>
      <path d="M0 420c88-38 148-38 236 0s156 38 244 0v220H0z" fill={p.surface} opacity="0.75" />
      <path d="M0 420c88-38 148-38 236 0s156 38 244 0" fill="none" stroke={p.accent} strokeWidth="0.8" opacity="0.4" />
      <path d="M0 458c88-38 148-38 236 0s156 38 244 0" fill="none" stroke={p.accent2} strokeWidth="0.6" opacity="0.35" />
      <g transform="translate(92 470)" fill="none" stroke={p.accent} strokeWidth="1.1" opacity="0.6">
        <path d="M0 80C0 26 24-14 58-44" />
        <ellipse cx="28" cy="30" rx="8" ry="18" transform="rotate(34 28 30)" fill={p.accent} opacity="0.28" />
        <ellipse cx="43" cy="6" rx="7" ry="16" transform="rotate(52 43 6)" fill={p.accent} opacity="0.22" />
        <ellipse cx="20" cy="52" rx="7" ry="15" transform="rotate(18 20 52)" fill={p.accent} opacity="0.2" />
      </g>
      <path d="M252 532h-124M252 542h-96" stroke={p.ink} strokeWidth="0.8" opacity="0.3" />
      <path d="M252 532h124M252 542h96" stroke={p.ink} strokeWidth="0.8" opacity="0.3" />
      <circle cx="252" cy="537" r="4" fill={p.accent2} />
      <circle cx="60" cy="600" r="2" fill={p.accent2} opacity="0.7" />
      <circle cx="420" cy="590" r="3" fill={p.accent} opacity="0.4" />
    </>
  );
}

function Threshold({ p }: { p: Template['palette'] }) {
  return (
    <>
      <rect width="480" height="640" fill={p.bg} />
      <rect x="0" y="0" width="480" height="640" fill="url(#none)" />
      <path d="M0 90h480M0 126h480" stroke={p.line} strokeWidth="0.8" opacity="0.6" />
      <path d="M96 640V286c0-80 64-144 144-144s144 64 144 144v354" fill={p.ink} opacity="0.92" />
      <path d="M120 640V292c0-66 54-120 120-120s120 54 120 120v348" fill={p.accent} />
      <path d="M150 640V300c0-50 40-90 90-90s90 40 90 90v340" fill={p.deep} />
      <path d="M240 640V320" stroke={p.accent2} strokeWidth="1" opacity="0.4" />
      <path d="M150 470h180M150 560h180" stroke={p.accent2} strokeWidth="0.7" opacity="0.4" />
      <path d="M0 610h480M0 624h480" stroke={p.ink} strokeWidth="0.8" opacity="0.25" />
      <g fill={p.accent2}>
        {[156, 186, 216, 246, 276, 306, 336].map((x, i) => (
          <g key={x}>
            <circle cx={x} cy={44 + (i % 3) * 10} r="7.5" opacity="0.9" />
            <path d={`M${x} ${0}V${40 + (i % 3) * 10}`} stroke={p.accent2} strokeWidth="0.6" opacity="0.6" />
          </g>
        ))}
      </g>
      <path d="M150 0c0 44 40 64 90 64s90-20 90-64" fill="none" stroke={p.accent2} strokeWidth="0.7" opacity="0.5" />
      <g stroke={p.accent2} strokeWidth="1" fill="none" opacity="0.7">
        <path d="M62 596c0-48 18-84 44-110" />
        <path d="M418 600c-4-42-18-76-42-100" />
      </g>
      {[
        [92, 520, -28],
        [76, 556, -6],
        [394, 526, 24],
        [410, 562, 4]
      ].map(([cx, cy, rot], i) => (
        <ellipse key={i} cx={cx} cy={cy} rx="11" ry="26" fill={p.accent2} opacity="0.28" transform={`rotate(${rot} ${cx} ${cy})`} />
      ))}
      <g fill={p.ink} opacity="0.5">
        <path d="M44 180h22v2H44zM420 220h22v2h-22z" />
      </g>
      <path d="M0 160h480" stroke={p.accent} strokeWidth="0.6" opacity="0.2" />
    </>
  );
}

function FirstYear({ p }: { p: Template['palette'] }) {
  return (
    <>
      <rect width="480" height="640" fill={p.bg} />
      <circle cx="240" cy="222" r="118" fill={p.glow} opacity="0.5" />
      <circle cx="240" cy="222" r="90" fill={p.surface} opacity="0.7" />
      <path d="M112 640V376c0-72 58-130 128-130s128 58 128 130v264" fill="none" stroke={p.accent} strokeWidth="1" opacity="0.45" />
      <g fill={p.surface}>
        <path d="M58 292c0-18 14-32 32-32s32 14 32 32h-8c-4-10-14-16-24-16s-20 6-24 16z" opacity="0.9" />
        <path d="M320 170c0-22 17-40 40-40s40 18 40 40h-10c-5-12-17-20-30-20s-25 8-30 20z" opacity="0.7" />
        <path d="M330 306c0-16 13-29 29-29s29 13 29 29h-8c-4-9-12-14-21-14s-17 5-21 14z" opacity="0.8" />
      </g>
      <g fill={p.accent2}>
        <path d="M214 124l5 13-5 13-5-13z" />
        <path d="M390 250l4 10-4 10-4-10z" opacity="0.8" />
        <path d="M74 386l3 8-3 8-3-8z" opacity="0.7" />
        <circle cx="152" cy="146" r="2.3" opacity="0.9" />
        <circle cx="336" cy="92" r="1.7" opacity="0.8" />
        <circle cx="424" cy="360" r="2.2" opacity="0.6" />
      </g>
      <path d="M104 446c26-30 58-46 92-46s56 12 82 34" fill="none" stroke={p.accent2} strokeWidth="0.9" opacity="0.5" />
      <g fill={p.accent} opacity="0.65">
        <circle cx="120" cy="500" r="3" />
        <circle cx="360" cy="500" r="3" />
        <circle cx="240" cy="590" r="4" opacity="0.4" />
        <circle cx="180" cy="560" r="2" />
        <circle cx="306" cy="552" r="2" />
      </g>
      <path d="M152 616h176" stroke={p.accent} strokeWidth="0.8" opacity="0.35" />
      <path d="M230 534c6-8 14-8 20 0M236 550c4-5 9-5 13 0" fill="none" stroke={p.accent} strokeWidth="1" opacity="0.5" />
      <path d="M0 0h480v20H0z" fill={p.accent} opacity="0.12" />
      <path d="M0 620h480v20H0z" fill={p.accent} opacity="0.1" />
    </>
  );
}

function Studio({ p, id }: { p: Template['palette']; id: string }) {
  return (
    <>
      <rect width="480" height="640" fill={p.bg} />
      <g stroke={p.line} strokeWidth="0.8">
        {[80, 160, 240, 320, 400].map((y) => (
          <path key={y} d={`M0 ${y}h480`} />
        ))}
        {[80, 160, 240, 320, 400].map((x) => (
          <path key={x} d={`M${x} 0v640`} />
        ))}
      </g>
      <rect x="320" y="0" width="160" height="160" fill={p.accent} />
      <circle cx="400" cy="80" r="34" fill="none" stroke={p.surface} strokeWidth="1.2" />
      <circle cx="400" cy="80" r="4" fill={p.accent2} />
      <circle cx="86" cy="500" r="58" fill={p.accent2} />
      <path d="M28 500h116M86 442v116" stroke={p.ink} strokeWidth="0.8" opacity="0.45" />
      <text x="24" y="316" fill={p.ink} fontFamily="var(--font-mono), monospace" fontSize="148" fontWeight="500" letterSpacing="-10">
        27
      </text>
      <path d="M24 336h208" stroke={p.ink} strokeWidth="1.4" />
      <rect x="24" y="366" width="92" height="3" fill={p.accent} />
      <rect x="24" y="378" width="54" height="3" fill={p.accent} opacity="0.4" />
      <g fill={p.ink} opacity="0.62">
        <rect x="24" y="424" width="6" height="6" />
        <rect x="40" y="424" width="6" height="6" opacity="0.5" />
        <rect x="56" y="424" width="6" height="6" opacity="0.25" />
      </g>
      <path d="M24 600h432" stroke={p.ink} strokeWidth="1.2" />
      <path d="M24 608h112" stroke={p.ink} strokeWidth="1.2" opacity="0.4" />
      <path d="M408 600v-40M416 600v-24M424 600v-56" stroke={p.accent} strokeWidth="2" />
      <circle cx="452" cy="584" r="8" fill={p.ink} />
      <path d="M0 0h480v640H0z" fill="none" stroke={p.ink} strokeWidth="2" />
    </>
  );
}

export function TemplateArt({
  template,
  className = ''
}: {
  template: Template;
  className?: string;
}) {
  const id = template.slug;
  const p = template.palette;
  return (
    <svg
      aria-hidden
      role="presentation"
      viewBox="0 0 480 640"
      preserveAspectRatio="xMidYMid slice"
      className={className}
    >
      {template.motif === 'gulmohar' ? <Gulmohar p={p} id={id} /> : null}
      {template.motif === 'noor' ? <Noor p={p} id={id} /> : null}
      {template.motif === 'saanjh' ? <Saanjh p={p} /> : null}
      {template.motif === 'mango' ? <Mango p={p} /> : null}
      {template.motif === 'moon' ? <Moon p={p} /> : null}
      {template.motif === 'threshold' ? <Threshold p={p} /> : null}
      {template.motif === 'firstyear' ? <FirstYear p={p} /> : null}
      {template.motif === 'studio' ? <Studio p={p} id={id} /> : null}
    </svg>
  );
}

export function JaaliPattern({
  color = '#A47C45',
  className = '',
  opacity = 0.5
}: {
  color?: string;
  className?: string;
  opacity?: number;
}) {
  return (
    <svg aria-hidden className={className} width="100%" height="100%">
      <defs>
        <pattern id="katha-jaali" width="56" height="56" patternUnits="userSpaceOnUse">
          <path d="M28 0L56 28L28 56L0 28Z" fill="none" stroke={color} strokeWidth="0.7" opacity={opacity} />
          <path d="M0 0L56 56M56 0L0 56" stroke={color} strokeWidth="0.35" opacity={opacity * 0.6} />
          <circle cx="28" cy="28" r="5" fill="none" stroke={color} strokeWidth="0.7" opacity={opacity} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#katha-jaali)" />
    </svg>
  );
}

export function OrnamentDivider({ className = '', color = 'var(--brass)' }: { className?: string; color?: string }) {
  return (
    <div aria-hidden className={`flex items-center gap-3 ${className}`}>
      <span className="h-px flex-1" style={{ background: color, opacity: 0.45 }} />
      <svg width="46" height="12" viewBox="0 0 46 12" fill="none" style={{ color }}>
        <path d="M0 6h15M31 6h15" stroke="currentColor" strokeWidth="0.8" opacity="0.5" />
        <path d="M23 0l7 6-7 6-7-6z" stroke="currentColor" strokeWidth="0.8" />
        <circle cx="23" cy="6" r="1.8" fill="currentColor" />
      </svg>
      <span className="h-px flex-1" style={{ background: color, opacity: 0.45 }} />
    </div>
  );
}

const PETALS = [
  { left: '6%', delay: '0s', duration: '18s', scale: 1, rotate: '12deg' },
  { left: '18%', delay: '4s', duration: '22s', scale: 0.7, rotate: '42deg' },
  { left: '31%', delay: '9s', duration: '19s', scale: 1.1, rotate: '78deg' },
  { left: '45%', delay: '2s', duration: '24s', scale: 0.85, rotate: '22deg' },
  { left: '59%', delay: '12s', duration: '20s', scale: 1.2, rotate: '54deg' },
  { left: '72%', delay: '6s', duration: '23s', scale: 0.75, rotate: '10deg' },
  { left: '86%', delay: '14s', duration: '18s', scale: 1, rotate: '68deg' },
  { left: '94%', delay: '8s', duration: '26s', scale: 0.65, rotate: '30deg' }
];

export function PetalField({ color = '#C7462D', opacity = 0.45 }: { color?: string; opacity?: number }) {
  return (
    <div aria-hidden className="petal-field">
      {PETALS.map((petal, index) => (
        <span
          key={index}
          className="petal"
          style={
            {
              left: petal.left,
              background: color,
              opacity,
              transform: `scale(${petal.scale}) rotate(${petal.rotate})`,
              animationDelay: petal.delay,
              animationDuration: petal.duration,
              '--delay': petal.delay,
              '--dur': petal.duration
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
