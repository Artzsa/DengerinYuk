import type { ObjectKind } from '../types';

interface IconProps {
  size?: number;
  className?: string;
}

const outline = '#2B2B2B';

const objectNames: Record<ObjectKind, string> = {
  apel: 'apel',
  semangka: 'semangka',
  jeruk: 'jeruk',
  bola: 'bola',
  buku: 'buku',
  ikan: 'ikan',
  permen: 'permen',
  hati: 'hati',
  tangan: 'tangan',
  rumah: 'rumah',
  air: 'air',
  mobil: 'mobil',
  bunga: 'bunga',
  kucing: 'kucing',
  payung: 'payung',
  lampu: 'lampu',
  baju: 'baju',
  kue: 'kue',
  puzzle: 'puzzle',
  api: 'api',
};

export function ObjectSvg({
  kind,
  size = 40,
  variant = 'solid',
}: {
  kind: ObjectKind;
  size?: number;
  variant?: 'solid' | 'missing';
}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 48 48',
    role: 'img' as const,
    'aria-hidden': true as const,
  };
  const isMissing = variant === 'missing';
  const fill = (color: string) => (isMissing ? '#FFFCF2' : color);
  const stroke = isMissing ? '#C9B98E' : outline;
  const dasharray = isMissing ? '5 4' : undefined;

  switch (kind) {
    case 'apel':
      return (
        <svg {...common}>
          <path d="M24 15c-2-2-5-3-8-2C9 15 6 20 7 27c1 9 8 17 17 17s16-8 17-17c1-7-2-12-9-14-3-1-6 0-8 2Z" fill={fill('#E8554E')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          <path d="M25 10c4-3 8-3 10-1-1 4-5 6-10 5Z" fill={fill('#6BCB77')} stroke={stroke} strokeWidth="2" strokeDasharray={dasharray} strokeLinejoin="round" />
          <path d="M24 14c0-4 2-7 6-8" fill="none" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={dasharray} />
          {!isMissing && <ellipse cx="16" cy="24" rx="4" ry="7" fill="#FFFFFF" opacity="0.35" transform="rotate(-18 16 24)" />}
        </svg>
      );
    case 'semangka':
      return (
        <svg {...common}>
          <ellipse cx="24" cy="26" rx="17" ry="14" fill={fill('#5FA85F')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} />
          <path d="M24 12c-3 8-3 20 0 28M15 15c-3 7-3 15 0 22M33 15c3 7 3 15 0 22" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeDasharray={dasharray} opacity={isMissing ? 0.75 : 1} />
          <path d="M24 12c0-3 2-5 5-6" fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeDasharray={dasharray} />
          {!isMissing && <ellipse cx="16" cy="20" rx="4" ry="6" fill="#FFFFFF" opacity="0.35" transform="rotate(-18 16 20)" />}
        </svg>
      );
    case 'jeruk':
      return (
        <svg {...common}>
          <circle cx="24" cy="27" r="15" fill={fill('#FF9F45')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} />
          <path d="M24 12c1-4 4-5 7-5-1 3-3 5-7 5Z" fill={fill('#6BCB77')} stroke={stroke} strokeWidth="2" strokeDasharray={dasharray} strokeLinejoin="round" />
          <path d="M24 12v-3" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeDasharray={dasharray} />
          {!isMissing && (
            <>
              <ellipse cx="17" cy="22" rx="4" ry="6" fill="#FFFFFF" opacity="0.35" transform="rotate(-18 17 22)" />
              <circle cx="29" cy="31" r="1.3" fill={outline} opacity="0.35" />
              <circle cx="21" cy="35" r="1.3" fill={outline} opacity="0.35" />
              <circle cx="31" cy="21" r="1.3" fill={outline} opacity="0.35" />
            </>
          )}
        </svg>
      );
    case 'bola':
      return (
        <svg {...common}>
          <circle cx="24" cy="25" r="15" fill={fill('#4D96FF')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} />
          {!isMissing && (
            <>
              <path d="M24 17l6 5-2 7h-8l-2-7 6-5Z" fill="#FFF9E6" stroke={outline} strokeWidth="1.8" strokeLinejoin="round" />
              <path d="M24 17V10M30 22l7-2M28 29l4 6M20 29l-4 6M18 22l-7-2" stroke="#FFF9E6" strokeWidth="2" strokeLinecap="round" fill="none" />
              <ellipse cx="17" cy="18" rx="4" ry="2.5" fill="#FFFFFF" opacity="0.4" transform="rotate(-30 17 18)" />
            </>
          )}
        </svg>
      );
    case 'buku':
      return (
        <svg {...common}>
          <path d="M8 12h14c2 0 3 1 3 3v26c0-2-1-3-3-3H8V12Z" fill={fill('#4D96FF')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          <path d="M40 12H26c-2 0-3 1-3 3v26c0-2 1-3 3-3h14V12Z" fill={fill('#FFF9E6')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          {!isMissing && (
            <>
              <path d="M12 20h7M12 25h7M29 20h7M29 25h7" stroke={outline} strokeWidth="1.8" strokeLinecap="round" />
              <path d="M34 12h5v9l-2.5-2-2.5 2v-9Z" fill="#E8554E" stroke={outline} strokeWidth="1.6" strokeLinejoin="round" />
            </>
          )}
        </svg>
      );
    case 'ikan':
      return (
        <svg {...common}>
          <path d="M18 15c3-5 8-7 13-6-2 2-3 4-3 7-4 0-7 0-10-1Z" fill={fill('#FF9F45')} stroke={stroke} strokeWidth="2" strokeDasharray={dasharray} strokeLinejoin="round" />
          <path d="M8 25c7-11 20-13 29-6l7-7v26l-7-7c-9 7-22 5-29-6Z" fill={fill('#4D96FF')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          {!isMissing && <circle cx="17" cy="22" r="2" fill={outline} />}
          {!isMissing && <path d="M33 19c2 4 2 8 0 12" stroke="#FFF9E6" strokeWidth="2" fill="none" />}
        </svg>
      );
    case 'permen':
      return (
        <svg {...common}>
          <path d="M17 24 7 18v12l10-6M31 24l10-6v12l-10-6" fill={fill('#FF9F45')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          <circle cx="24" cy="24" r="11" fill={fill('#E8554E')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} />
          {!isMissing && <path d="M18 20c3-3 9-3 12 0M20 28c2 2 6 2 8 0" fill="none" stroke="#FFF9E6" strokeWidth="2.2" strokeLinecap="round" />}
        </svg>
      );
    case 'hati':
      return (
        <svg {...common}>
          <path d="M24 40S6 28 6 17c0-6 5-10 10-10 4 0 7 2 8 5 1-3 4-5 8-5 5 0 10 4 10 10 0 11-18 23-18 23Z" fill={fill('#E8554E')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          {!isMissing && <path d="M13 18c0-3 2-5 5-5" fill="none" stroke="#FFF9E6" strokeWidth="2.5" strokeLinecap="round" />}
        </svg>
      );
    case 'tangan':
      return (
        <svg {...common}>
          <path d="M15 40V25c0-3 2-5 4-5s4 2 4 5V13c0-3 2-5 4-5s4 2 4 5v10c0-2 2-4 4-4s4 2 4 5v12c0 5-4 9-9 9H20c-3 0-5-2-5-5Z" fill={fill('#F2C6A0')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          {!isMissing && (
            <>
              <path d="M15 33h20" stroke={outline} strokeWidth="2" strokeLinecap="round" />
              <path d="M23 18v7M31 20v8" stroke={outline} strokeWidth="1.8" strokeLinecap="round" />
            </>
          )}
        </svg>
      );
    case 'rumah':
      return (
        <svg {...common}>
          <path d="M5 24 24 7l19 17Z" fill={fill('#C97B4A')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          {!isMissing && <rect x="33" y="10" width="6" height="9" fill="#8A5A33" stroke={outline} strokeWidth="1.8" strokeLinejoin="round" />}
          <rect x="9" y="23" width="30" height="19" fill={fill('#FFC93C')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} />
          <rect x="20" y="31" width="8" height="11" fill={fill('#4D96FF')} stroke={stroke} strokeWidth="2" strokeDasharray={dasharray} />
          <rect x="12" y="27" width="6" height="6" fill={fill('#FFF9E6')} stroke={stroke} strokeWidth="2" strokeDasharray={dasharray} />
          {!isMissing && <circle cx="26" cy="36" r="1.2" fill={outline} />}
        </svg>
      );
    case 'air':
      return (
        <svg {...common}>
          <path d="M24 5C16 18 10 25 10 32a14 14 0 0 0 28 0C38 25 32 18 24 5Z" fill={fill('#4D96FF')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          {!isMissing && (
            <>
              <path d="M17 31c0 4 3 7 7 7" fill="none" stroke="#FFF9E6" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="30" cy="22" r="2" fill="none" stroke="#FFF9E6" strokeWidth="1.6" opacity="0.8" />
              <circle cx="33" cy="30" r="1.4" fill="none" stroke="#FFF9E6" strokeWidth="1.5" opacity="0.8" />
            </>
          )}
        </svg>
      );
    case 'mobil':
      return (
        <svg {...common}>
          <path d="M8 29h32v9H8z" fill={fill('#4D96FF')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          <path d="M14 29l5-9h10l5 9" fill={fill('#FFF9E6')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          {!isMissing && (
            <>
              <path d="M24 20v9" stroke={outline} strokeWidth="1.8" />
              <circle cx="38" cy="33" r="2" fill="#FFC93C" stroke={outline} strokeWidth="1.6" />
              <circle cx="15" cy="39" r="1.6" fill="#FFF9E6" />
              <circle cx="33" cy="39" r="1.6" fill="#FFF9E6" />
            </>
          )}
          <circle cx="15" cy="39" r="4" fill={outline} />
          <circle cx="33" cy="39" r="4" fill={outline} />
        </svg>
      );
    case 'bunga':
      return (
        <svg {...common}>
          <circle cx="24" cy="11" r="7" fill={fill('#F29AB2')} stroke={stroke} strokeWidth="2" strokeDasharray={dasharray} />
          <circle cx="37" cy="24" r="7" fill={fill('#F29AB2')} stroke={stroke} strokeWidth="2" strokeDasharray={dasharray} />
          <circle cx="24" cy="37" r="7" fill={fill('#F29AB2')} stroke={stroke} strokeWidth="2" strokeDasharray={dasharray} />
          <circle cx="11" cy="24" r="7" fill={fill('#F29AB2')} stroke={stroke} strokeWidth="2" strokeDasharray={dasharray} />
          <circle cx="24" cy="24" r="7" fill={fill('#FFC93C')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} />
        </svg>
      );
    case 'kucing':
      return (
        <svg {...common}>
          <path d="M11 22 9 8l12 7a18 18 0 0 1 6 0l12-7-2 14a18 18 0 0 1 3 10c0 10-8 16-16 16S8 42 8 32a18 18 0 0 1 3-10Z" fill={fill('#FFC93C')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          {!isMissing && (
            <>
              <path d="M13 13l4 5-5 2Z" fill="#F29AB2" stroke={outline} strokeWidth="1.6" strokeLinejoin="round" />
              <path d="M35 13l-4 5 5 2Z" fill="#F29AB2" stroke={outline} strokeWidth="1.6" strokeLinejoin="round" />
              <path d="M11 31H4M12 35l-6 2M37 31h7M36 35l6 2" stroke={outline} strokeWidth="1.6" strokeLinecap="round" />
              <path d="M22 34h4l-2 3Z" fill="#E8554E" stroke={outline} strokeWidth="1.4" strokeLinejoin="round" />
            </>
          )}
          <circle cx="18" cy="29" r="2" fill={outline} />
          <circle cx="30" cy="29" r="2" fill={outline} />
          <path d="M21 35c2 2 4 2 6 0" fill="none" stroke={outline} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'payung':
      return (
        <svg {...common}>
          <path d="M5 25a19 19 0 0 1 38 0c-3 3-6 3-9 0-3 3-6 3-10 0-3 3-6 3-9 0-3 3-6 3-10 0Z" fill={fill('#4D96FF')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          <path d="M24 28v12a5 5 0 0 0 10 0" fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" strokeDasharray={dasharray} />
          {!isMissing && <path d="M24 8v17M14 12l4 13M34 12l-4 13" stroke={outline} strokeWidth="1.8" />}
        </svg>
      );
    case 'lampu':
      return (
        <svg {...common}>
          <circle cx="24" cy="20" r="13" fill={fill('#FFC93C')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} />
          {!isMissing && <ellipse cx="19" cy="16" rx="3.5" ry="5" fill="#FFFFFF" opacity="0.45" transform="rotate(-20 19 16)" />}
          <path d="M18 32h12M19 37h10" stroke={stroke} strokeWidth="3" strokeLinecap="round" strokeDasharray={dasharray} />
          {!isMissing && <path d="M24 3v3M11 11l2 2M37 11l-2 2M5 20h3M40 20h3" stroke="#FF9F45" strokeWidth="2.5" strokeLinecap="round" />}
        </svg>
      );
    case 'baju':
      return (
        <svg {...common}>
          <path d="M17 8 7 13l3 6 4-2v21h20V17l4 2 3-6-10-5a7 7 0 0 1-14 0Z" fill={fill('#4D96FF')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          {!isMissing && (
            <>
              <path d="M17 8a7 7 0 0 0 14 0" fill="none" stroke={outline} strokeWidth="2" />
              <path d="M14 34h20" stroke={outline} strokeWidth="1.8" strokeLinecap="round" />
            </>
          )}
        </svg>
      );
    case 'kue':
      return (
        <svg {...common}>
          <rect x="12" y="17" width="24" height="8" rx="3" fill={fill('#FFF9E6')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} />
          <rect x="8" y="25" width="32" height="15" rx="3" fill={fill('#F29AB2')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} />
          <path d="M24 17v-6" stroke={outline} strokeWidth="2.5" strokeLinecap="round" />
          {!isMissing && <path d="M24 3c2 3 3 4 3 6a3 3 0 1 1-6 0c0-2 1-3 3-6Z" fill={fill('#FFC93C')} stroke={stroke} strokeWidth="1.8" strokeDasharray={dasharray} strokeLinejoin="round" />}
        </svg>
      );
    case 'puzzle':
      return (
        <svg {...common}>
          <path d="M14 8h9a6 6 0 1 1 9 0h8v9a6 6 0 1 0 0 9v14H30a6 6 0 1 0-12 0h-4V26a6 6 0 1 1 0-9V8Z" fill={fill('#6BCB77')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
        </svg>
      );
    case 'api':
      return (
        <svg {...common}>
          <path d="M24 4c3 6 10 10 10 18a10 10 0 1 1-20 0c0-5 3-8 5-11 1 3 2 5 4 6-1-4 0-9 1-13Z" fill={fill('#FF9F45')} stroke={stroke} strokeWidth="2.5" strokeDasharray={dasharray} strokeLinejoin="round" />
          <path d="M24 24c2 2 3 4 3 6a3 3 0 1 1-6 0c0-2 1-4 3-6Z" fill={fill('#FFC93C')} stroke={stroke} strokeWidth="1.8" strokeDasharray={dasharray} strokeLinejoin="round" />
        </svg>
      );
  }
}

const objectLabelsEn: Record<string, [string, string]> = {
  apel: ['apple', 'apples'], semangka: ['watermelon', 'watermelons'], jeruk: ['orange', 'oranges'],
  bola: ['ball', 'balls'], buku: ['book', 'books'], ikan: ['fish', 'fish'], permen: ['candy', 'candies'],
  hati: ['heart', 'hearts'], tangan: ['hand', 'hands'], rumah: ['house', 'houses'], air: ['water', 'water'],
  mobil: ['car', 'cars'], bunga: ['flower', 'flowers'], kucing: ['cat', 'cats'], payung: ['umbrella', 'umbrellas'],
  lampu: ['lamp', 'lamps'], baju: ['shirt', 'shirts'], kue: ['cake', 'cakes'], puzzle: ['puzzle', 'puzzles'],
  api: ['fire', 'fires'],
};

export function optionLabel(value: string, language: 'id' | 'en' = 'id'): string {
  if (language === 'en') {
    if (value === 'ya') return 'Yes';
    if (value === 'tidak') return 'No';
    const [kind, count] = value.split(':');
    const pair = objectLabelsEn[kind] ?? [kind, kind];
    return `${count} ${count === '1' ? pair[0] : pair[1]}`;
  }
  if (value === 'ya') return 'Ya';
  if (value === 'tidak') return 'Tidak';
  const [kind, count] = value.split(':');
  return `${count} ${objectNames[kind as ObjectKind] ?? kind}`;
}

export function OptionArt({ value }: { value: string }) {
  const [kind, countText] = value.split(':');
  const count = Math.max(1, Math.min(Number(countText) || 1, 7));
  const objectKind = kind as ObjectKind;

  return (
    <span className="option-art" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <ObjectSvg key={index} kind={objectKind} size={34} />
      ))}
    </span>
  );
}

export function SpeakerIcon({ size = 44, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path d="M10 19v10h7l9 7V12l-9 7h-7Z" fill="currentColor" stroke={outline} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M32 17c4 4 4 10 0 14M37 12c7 7 7 17 0 24" fill="none" stroke={outline} strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}

export function StarIcon({ size = 24, filled = true }: IconProps & { filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5L7 14.5l-5-5 7-1L12 2Z" fill={filled ? '#FFC93C' : '#FFF9E6'} stroke={outline} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export function LockIcon({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 10V7a6 6 0 0 1 12 0v3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="4" y="10" width="16" height="11" rx="3" fill="currentColor" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="15.5" r="1.6" fill="#FFF9E6" />
    </svg>
  );
}

export function ListeningIllustration() {
  return (
    <svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label="Ilustrasi telinga dengan gelombang suara">
      <circle cx="90" cy="90" r="74" fill="#FFF9E6" stroke={outline} strokeWidth="3" />
      <path d="M74 118c-4-7-6-15-4-23 2-9 9-14 18-13 8 1 12 7 11 14-1 6-5 9-10 8-4-1-6-4-5-8" fill="#FFC93C" stroke={outline} strokeWidth="3" strokeLinecap="round" />
      <path d="M84 86c-1-14 7-24 20-24 12 0 20 9 20 21 0 13-9 22-21 22-5 0-9-1-12-4" fill="none" stroke={outline} strokeWidth="3" strokeLinecap="round" />
      <path d="M58 71c-7 7-11 17-11 28M48 58c-11 12-17 27-17 44" fill="none" stroke="#4D96FF" strokeWidth="4" strokeLinecap="round" />
      <path d="M126 66c8 7 13 17 13 28M138 52c12 12 19 28 19 46" fill="none" stroke="#4D96FF" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function TrophyIllustration() {
  return (
    <svg width="150" height="150" viewBox="0 0 150 150" role="img" aria-label="Ilustrasi piala">
      <path d="M48 30h54v30c0 18-12 30-27 30S48 78 48 60V30Z" fill="#FFC93C" stroke={outline} strokeWidth="3" />
      <path d="M48 38H32v12c0 12 8 20 19 20M102 38h16v12c0 12-8 20-19 20" fill="none" stroke={outline} strokeWidth="3" />
      <path d="M75 90v18M58 108h34M52 116h46v8H52z" fill="#4D96FF" stroke={outline} strokeWidth="3" strokeLinejoin="round" />
      <path d="m75 42 4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1 4-9Z" fill="#FFF9E6" stroke={outline} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function CatAvatar({ size = 64 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Avatar kucing">
      <path d="M12 26 10 8l16 10a24 24 0 0 1 12 0L54 8l-2 18a22 22 0 0 1 4 13c0 13-10 21-24 21S8 52 8 39a22 22 0 0 1 4-13Z" fill="#FFC93C" stroke={outline} strokeWidth="3" strokeLinejoin="round" />
      <path d="M18 16 22 26M46 16 42 26" stroke={outline} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="23" cy="36" r="2.6" fill={outline} />
      <circle cx="41" cy="36" r="2.6" fill={outline} />
      <path d="M28 44c2 2 6 2 8 0" fill="none" stroke={outline} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function CheckIcon({ size = 30 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="#6BCB77" stroke={outline} strokeWidth="2" />
      <path d="m9 16 5 5 10-11" fill="none" stroke={outline} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function RetryIcon({ size = 30 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="#FF9F45" stroke={outline} strokeWidth="2" />
      <path d="M22 12a8 8 0 1 0 1 8" fill="none" stroke={outline} strokeWidth="3" strokeLinecap="round" />
      <path d="M22 7v5h-5" fill="none" stroke={outline} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CardIllustration({
  kind,
  total,
  present,
}: {
  kind: ObjectKind;
  total: number;
  present: number;
}) {
  const count = Math.max(1, Math.min(total, 12));
  const solid = Math.max(0, Math.min(present, count));
  const rows = Math.ceil(count / 5);

  return (
    <svg
      className="card-objects"
      viewBox={`0 0 240 ${rows * 52}`}
      role="img"
      aria-label={`${count} ${objectNames[kind]}, ${solid} benda utuh dan ${count - solid} benda garis putus-putus`}
    >
      {Array.from({ length: rows }, (_, row) => (
        <ellipse key={`baseline-${row}`} cx="120" cy={row * 52 + 44} rx="108" ry="5" fill="#EADFC0" opacity="0.75" />
      ))}
      {Array.from({ length: count }, (_, index) => (
        <g
          key={index}
          transform={`translate(${(index % 5) * 48 + 2} ${Math.floor(index / 5) * 52})`}
        >
          <ObjectSvg kind={kind} size={40} variant={index < solid ? 'solid' : 'missing'} />
        </g>
      ))}
    </svg>
  );
}

export function HijabAvatar({ size = 48 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Avatar anak berhijab">
      <circle cx="32" cy="32" r="31" fill="#FFF9E6" />
      <path d="M10 62c2-10 11-15 22-15s20 5 22 15Z" fill="#4D96FF" stroke={outline} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M14 31c0-12 8-21 18-21s18 9 18 21v7c0 3-3 5-6 5H20c-3 0-6-2-6-5v-7Z" fill="#4D96FF" stroke={outline} strokeWidth="2.5" />
      <path d="M22 28c0-8 4-12 10-12s10 4 10 12v5c0 7-4 12-10 12s-10-5-10-12v-5Z" fill="#F2C6A0" stroke={outline} strokeWidth="2.2" />
      <path d="M22 28c1-8 5-12 10-12 4 0 7 2 9 6-6-1-10 2-14 7l-5-1Z" fill="#4D96FF" stroke={outline} strokeWidth="2" />
      <circle cx="28" cy="33" r="1.8" fill={outline} />
      <circle cx="36" cy="33" r="1.8" fill={outline} />
      <path d="M29 39c2 2 4 2 6 0" fill="none" stroke={outline} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function VolumeIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" stroke={outline} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M17 9c2 2 2 4 0 6" fill="none" stroke={outline} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
