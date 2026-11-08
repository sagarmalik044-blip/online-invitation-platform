import { TEMPLATES } from '@/src/data/templates';
import { formatMoney } from '@/src/lib/currency';

export default function Marketplace({ searchParams }: { searchParams: { q?: string; tradition?: string } }) {
  const q = (searchParams.q ?? '').toLowerCase();
  const list = TEMPLATES.filter(
    (t) =>
      (!q || t.title.toLowerCase().includes(q)) &&
      (!searchParams.tradition || t.tradition === searchParams.tradition)
  );
  return (
    <main className="p-8 max-w-6xl mx-auto">
      <h1 className="font-serif text-4xl text-luxury-gold">Marketplace</h1>
      <form className="flex gap-2 mt-4">
        <input name="q" placeholder="Search weddings, birthdays…" className="text-black px-3 py-2 rounded w-full" defaultValue={searchParams.q} />
        <button className="bg-luxury-gold text-black px-4 py-2 rounded">Search</button>
      </form>
      <div className="grid md:grid-cols-3 gap-6 mt-8">
        {list.map((t) => (
          <div key={t.slug} className="border border-luxury-gold/30 rounded-xl p-5 bg-white/5">
            <h2 className="font-serif text-xl">{t.title}</h2>
            <p className="text-sm opacity-70">{t.tradition} · {formatMoney(t.priceCents, 'INR')}</p>
            <div className="flex gap-2 mt-4">
              <a href={`/customize/${t.slug}`} className="bg-luxury-gold text-black px-3 py-1 rounded text-sm">Buy + Customize</a>
              <a href={`/?preview=${t.slug}`} className="border px-3 py-1 rounded text-sm">3D Preview</a>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
