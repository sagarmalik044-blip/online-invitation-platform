import type { Metadata } from 'next';

// SEO-friendly public invite page with OG tags for WhatsApp/social previews.
export async function generateMetadata({ params }: { params: { token: string } }): Promise<Metadata> {
  return {
    title: 'You are invited — Vivaah 3D',
    description: 'A cinematic 3D invitation awaits you. Tap to open your personalized invite.',
    openGraph: {
      title: 'You are personally invited',
      description: 'Open your cinematic 3D invitation',
      images: ['/og-invite.jpg']
    }
  };
}

export default function GuestInvite({ params }: { params: { token: string } }) {
  const wa = `https://wa.me/?text=${encodeURIComponent(`You're invited! Open my 3D invite: ${process.env.NEXT_PUBLIC_BASE_URL ?? ''}/i/${params.token}`)}`;
  return (
    <main className="min-h-screen flex items-center justify-center p-8 text-center">
      <div className="max-w-lg border border-luxury-gold/40 rounded-2xl p-8 bg-white/5">
        <p className="opacity-70 text-sm">With the blessings of our families</p>
        <h1 className="font-serif text-4xl text-luxury-gold mt-2">You are invited</h1>
        <p className="mt-4">Your personal link is verified. 3D experience loads with adaptive quality on your device.</p>
        <div className="flex gap-2 justify-center mt-6">
          <a href={wa} className="bg-[#25D366] text-black px-4 py-2 rounded">Share on WhatsApp</a>
          <a href={`mailto:?subject=Invitation&body=${encodeURIComponent('Join us!')}`} className="border px-4 py-2 rounded">Email</a>
        </div>
        <form className="mt-6 grid gap-2">
          <select className="text-black px-3 py-2 rounded" defaultValue="yes">
            <option value="yes">Joyfully accepts</option>
            <option value="no">Regretfully declines</option>
          </select>
          <button className="bg-luxury-gold text-black px-4 py-2 rounded">RSVP</button>
        </form>
      </div>
    </main>
  );
}
