import { ImageResponse } from 'next/og';

export const OG_SIZE = { width: 1200, height: 630 } as const;

const PAPER = '#F6F0E4';
const PAPER_LIGHT = '#FFFDF8';
const INK = '#241611';
const VERMILION = '#B83A2B';
const MARIGOLD = '#E7A23A';
const SAGE = '#68785A';

function BrandMark({ size = 64, background = VERMILION }: { size?: number; background?: string }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        background,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative'
      }}
    >
      <div
        style={{
          width: size * 0.46,
          height: size * 0.52,
          border: `${Math.max(3, size * 0.06)}px solid ${PAPER_LIGHT}`,
          borderBottom: 'none',
          borderTopLeftRadius: 999,
          borderTopRightRadius: 999,
          display: 'flex'
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: size * 0.16,
          bottom: size * 0.16,
          width: size * 0.14,
          height: size * 0.14,
          background: MARIGOLD,
          display: 'flex'
        }}
      />
    </div>
  );
}

function CornerArch({ accent, size = 330 }: { accent: string; size?: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        right: -70,
        top: 70,
        width: size,
        height: size * 1.2,
        border: `10px solid ${accent}`,
        borderBottom: 'none',
        borderTopLeftRadius: 999,
        borderTopRightRadius: 999,
        opacity: 0.12,
        display: 'flex'
      }}
    />
  );
}

export function createBrandOgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: PAPER,
          color: INK,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          padding: '62px 74px',
          overflow: 'hidden'
        }}
      >
        <CornerArch accent={VERMILION} />
        <div
          style={{
            position: 'absolute',
            left: 74,
            bottom: 96,
            width: 320,
            height: 320,
            borderRadius: 160,
            background: MARIGOLD,
            opacity: 0.12,
            display: 'flex'
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <BrandMark size={58} />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', fontSize: 44, fontWeight: 700, letterSpacing: '-0.06em', lineHeight: 1 }}>
                katha<span style={{ color: VERMILION }}>.</span>
              </div>
              <div style={{ display: 'flex', fontSize: 15, letterSpacing: '0.22em', textTransform: 'uppercase', color: '#7A6A5E', marginTop: 10 }}>
                Living invitations
              </div>
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              border: `2px solid ${VERMILION}`,
              color: VERMILION,
              padding: '12px 18px',
              fontSize: 14,
              letterSpacing: '0.18em',
              textTransform: 'uppercase'
            }}
          >
            Made in India
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', maxWidth: 900 }}>
          <div style={{ display: 'flex', width: 88, height: 6, background: VERMILION, marginBottom: 28 }} />
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              fontSize: 104,
              lineHeight: 0.94,
              letterSpacing: '-0.055em',
              fontWeight: 700
            }}
          >
            <span>Every celebration</span>
            <span>
              has a <span style={{ color: VERMILION, fontStyle: 'italic' }}>story.</span>
            </span>
          </div>
          <div style={{ display: 'flex', fontSize: 24, lineHeight: 1.45, color: '#6E5B4E', marginTop: 30, maxWidth: 820 }}>
            One living link for the invitation, RSVP, guest list, wishes, gifting and check-in.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            borderTop: '1px solid #D8C9B5',
            paddingTop: 22,
            marginTop: 34,
            fontSize: 14,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: '#7A6A5E'
          }}
        >
          <span>Weddings · Nikah · Birthdays · Every occasion</span>
          <span style={{ color: SAGE }}>katha.events</span>
        </div>
      </div>
    ),
    OG_SIZE
  );
}

export function createEventOgImage({
  title,
  hosts,
  dateLabel,
  venue,
  accent,
  bg,
  ink
}: {
  title: string;
  hosts: string[];
  dateLabel: string;
  venue: string;
  accent: string;
  bg: string;
  ink: string;
}) {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: bg,
          color: ink,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          padding: '58px 72px',
          overflow: 'hidden'
        }}
      >
        <CornerArch accent={accent} size={360} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <BrandMark size={46} background={accent} />
            <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, letterSpacing: '-0.055em' }}>
              katha<span style={{ color: accent }}>.</span>
            </div>
          </div>
          <div style={{ display: 'flex', fontSize: 13, letterSpacing: '0.2em', textTransform: 'uppercase', opacity: 0.6 }}>
            A living invitation
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', maxWidth: 930 }}>
          <div style={{ display: 'flex', fontSize: 15, letterSpacing: '0.22em', textTransform: 'uppercase', color: accent, marginBottom: 18 }}>
            {hosts.length ? hosts.join(' & ') : 'You are invited'}
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              fontSize: title.length > 26 ? 74 : 94,
              lineHeight: 0.96,
              letterSpacing: '-0.055em',
              fontWeight: 700
            }}
          >
            {title}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 30, fontSize: 22, color: ink, opacity: 0.72 }}>
            <span>{dateLabel}</span>
            {venue ? <span style={{ opacity: 0.4 }}>·</span> : null}
            {venue ? <span>{venue}</span> : null}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            borderTop: `1px solid ${ink}33`,
            paddingTop: 20,
            marginTop: 32,
            fontSize: 13,
            letterSpacing: '0.15em',
            textTransform: 'uppercase',
            opacity: 0.6
          }}
        >
          <span>RSVP · Guest Lens · Wishes · Check-in</span>
          <span>Katha</span>
        </div>
      </div>
    ),
    OG_SIZE
  );
}

export function createMarkImage(size = 180) {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: VERMILION,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative'
        }}
      >
        <div
          style={{
            width: size * 0.46,
            height: size * 0.52,
            border: `${Math.max(6, size * 0.055)}px solid ${PAPER_LIGHT}`,
            borderBottom: 'none',
            borderTopLeftRadius: 999,
            borderTopRightRadius: 999,
            display: 'flex'
          }}
        />
        <div
          style={{
            position: 'absolute',
            right: size * 0.17,
            bottom: size * 0.17,
            width: size * 0.13,
            height: size * 0.13,
            background: MARIGOLD,
            display: 'flex'
          }}
        />
      </div>
    ),
    { width: size, height: size }
  );
}
