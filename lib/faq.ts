export type FaqItem = { question: string; answer: string; category: 'Product' | 'Guests' | 'Payments' | 'Privacy' };

export const FAQ_ITEMS: FaqItem[] = [
  {
    category: 'Product',
    question: 'Is Katha only for weddings?',
    answer:
      'No. Katha is built for every celebration — weddings, nikah, engagements, birthdays, anniversaries, baby showers, housewarmings and corporate gatherings. The templates change their art direction and page structure to suit the occasion; the host tools underneath stay the same.'
  },
  {
    category: 'Product',
    question: 'Do guests need to download an app or create an account?',
    answer:
      'Never. Guests open one link in their browser, see a personalised invitation, RSVP, leave a wish and get a guest pass. No passwords, no app store, no “please install” moment.'
  },
  {
    category: 'Product',
    question: 'Is this a wedding video or a PDF?',
    answer:
      'Neither. A Katha invitation is a living web page. The date, venue, schedule, guest list and RSVP answers stay editable right up to the event. Change a detail once and every guest sees the latest version.'
  },
  {
    category: 'Product',
    question: 'Can I scan my existing printed invitation?',
    answer:
      'Yes — paste the text or upload a photo in AI Atelier and Katha will pull out names, dates, venue and event type. The offline parser handles typical English invitations out of the box. Add an OpenAI key in production for vision-based OCR and messier invites.'
  },
  {
    category: 'Product',
    question: 'Does the invitation work in Hindi?',
    answer:
      'The interface is English-first with Devanagari accents, and all your content — names, messages, rituals — accepts Hindi and other Indian scripts. Full Hindi UI translation is on the roadmap; Hindi guest messages and bilingual invite content work today.'
  },
  {
    category: 'Guests',
    question: 'How does Guest Lens personalisation work?',
    answer:
      'Each guest gets their own secure link. When they open it, Katha greets them by name, includes their allowed plus-ones and remembers their RSVP and meal choice. The host can prepare a WhatsApp message for each guest from the guest list.'
  },
  {
    category: 'Guests',
    question: 'Can guests RSVP without a personal link?',
    answer:
      'Yes. You can share the public invite link, and guests can respond with their name and phone number. If they were already on your list, their response attaches to the existing record rather than creating a duplicate.'
  },
  {
    category: 'Guests',
    question: 'Do you support check-in at the venue?',
    answer:
      'Every guest gets a printable guest pass with a QR code. The host check-in desk lets your team search by name or token, mark arrivals, and see who has already come in. Offline-first scanning is planned; today it needs a live connection.'
  },
  {
    category: 'Payments',
    question: 'What does Katha cost?',
    answer:
      'The Free plan is genuinely free for up to 25 guests, with a small Katha watermark. Utsav is ₹1,999 per event for up to 300 guests, with no watermark and priority WhatsApp support. Atelier is ₹4,999 per event for up to 3,000 guests, with the same tools and a design review on request. One-time pricing — no per-guest fees and no subscription.'
  },
  {
    category: 'Payments',
    question: 'How do gifts and payments work?',
    answer:
      'Plan upgrades and guest gifts run through Razorpay. Gift money is collected against the event and can be settled to the host; Katha retains a 5% platform fee by default, configurable by the operator. Without live Razorpay keys, the app runs in demo mode and clearly labels that no money moved.'
  },
  {
    category: 'Privacy',
    question: 'Who can see my guest list?',
    answer:
      'Only you. The guest list is never exposed on the public invitation. Personal links use random tokens stored as hashes, so the database alone cannot be used to guess a guest’s URL. Every guest can only see their own RSVP details through their own link.'
  },
  {
    category: 'Privacy',
    question: 'Can I export my data or delete an event?',
    answer:
      'Yes. Export your guest list to CSV at any time from the dashboard, and delete an event (including its guests, RSVPs and wishes) from settings. Deleting an event is permanent; download anything you need first.'
  }
];
