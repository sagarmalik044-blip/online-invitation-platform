'use client';
import { useState } from 'react';

// Customization studio: edits names/dates/venue/palette, live preview, AI wording assist.
export default function Customize({ params }: { params: { slug: string } }) {
  const [form, setForm] = useState({ groomName: 'Aarav', brideName: 'Diya', date: '12 Feb 2027', venue: 'Jaipur Palace', tradition: 'HINDU', occasion: 'WEDDING', tone: 'traditional' });
  const [aiText, setAiText] = useState('');
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function aiAssist() {
    const r = await fetch('/api/ai/copy', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ names: `${form.groomName} & ${form.brideName}`, occasion: form.occasion, tradition: form.tradition, tone: form.tone })
    });
    const j = await r.json();
    setAiText(j.text ?? JSON.stringify(j));
  }

  async function quote() {
    const r = await fetch('/api/checkout/quote', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'TEMPLATE', grossCents: 499900, influencerPct: 10 })
    });
    alert(JSON.stringify(await r.json()));
  }

  return (
    <main className="p-8 max-w-4xl mx-auto">
      <h1 className="font-serif text-3xl text-luxury-gold">Customize — {params.slug}</h1>
      <div className="grid gap-3 mt-6">
        {(['groomName', 'brideName', 'date', 'venue'] as const).map((k) => (
          <input key={k} value={form[k]} onChange={set(k)} className="text-black px-3 py-2 rounded" placeholder={k} />
        ))}
        <div className="flex gap-2">
          <button onClick={aiAssist} className="border px-4 py-2 rounded">AI wording assist</button>
          <button onClick={quote} className="bg-luxury-gold text-black px-4 py-2 rounded">Get ledger quote</button>
        </div>
        {aiText && <p className="bg-white/10 p-4 rounded whitespace-pre-wrap">{aiText}</p>}
        <div className="border border-luxury-gold/40 rounded p-6 mt-4">
          <p className="font-serif text-2xl">{form.groomName} weds {form.brideName}</p>
          <p className="opacity-80">{form.date} · {form.venue}</p>
        </div>
      </div>
    </main>
  );
}
