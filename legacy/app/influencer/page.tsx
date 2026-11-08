export default function Influencer() {
  return (
    <main className="p-8 max-w-4xl mx-auto">
      <h1 className="font-serif text-3xl text-luxury-gold">Influencer dashboard</h1>
      <p className="mt-2 text-sm opacity-70">Commission applies strictly to template purchase price only — never to gifts/sagun.</p>
      <div className="grid md:grid-cols-3 gap-4 mt-6">
        {['Clicks: 1,240', 'Conversions: 38', 'Earnings: ₹18,050 (pending approval)'].map((c) => (
          <div key={c} className="border rounded p-4 bg-white/5">{c}</div>
        ))}
      </div>
    </main>
  );
}
