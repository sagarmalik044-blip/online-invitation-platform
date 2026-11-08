import dynamic from 'next/dynamic';
const ScrollEngine = dynamic(() => import('@/src/3d/ScrollEngine').then((m) => m.ScrollEngine), { ssr: false });

const SECTIONS = [
  { title: 'A cinematic invitation', body: 'Camera flies through a golden mandap as you scroll. This is not a PDF — it is a film starring your family.' },
  { title: 'Rooted in tradition', body: 'Hindu, Nikah, Christian, Anand Karaj, South Indian, Bengali, Punjabi collections — authentic palettes, motifs and music cues.' },
  { title: 'One link per guest', body: 'Bulk-upload your guest list. Each guest gets a personal link with their name, QR code, WhatsApp + Email share, and RSVP tracking.' }
];

export default function Home() {
  return (
    <main>
      <header className="absolute top-0 z-10 w-full flex justify-between p-6">
        <h1 className="font-serif text-2xl text-luxury-gold">Vivaah 3D</h1>
        <nav className="flex gap-4 text-sm">
          <a href="/templates">Marketplace</a>
          <a href="/admin">Admin</a>
          <a href="/influencer">Influencers</a>
        </nav>
      </header>
      <ScrollEngine sections={SECTIONS} />
    </main>
  );
}
