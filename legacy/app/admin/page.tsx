export default function Admin() {
  return (
    <main className="p-8 max-w-6xl mx-auto">
      <h1 className="font-serif text-3xl text-luxury-gold">Admin / Creator Panel</h1>
      <div className="grid md:grid-cols-4 gap-4 mt-6">
        {['Templates', 'Ads slots', 'Coupons / flash sales', 'Analytics: sales, funnels, sources'].map((c) => (
          <div key={c} className="border border-luxury-gold/30 rounded p-4 bg-white/5">{c}</div>
        ))}
      </div>
      <p className="mt-6 text-sm opacity-70">Template upload: GLB (Draco-compressed) + timelineConfig JSON + tradition tags + price. Coupon engine supports %/flat, flash-sale windows, first-purchase-only. Analytics reads TemplateSaleLedger vs GiftLedger separately.</p>
    </main>
  );
}
