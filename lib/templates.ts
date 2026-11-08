export type OccasionId =
  | 'wedding'
  | 'nikah'
  | 'engagement'
  | 'birthday'
  | 'anniversary'
  | 'baby-shower'
  | 'housewarming'
  | 'corporate';

export type MotifId =
  | 'gulmohar'
  | 'noor'
  | 'saanjh'
  | 'mango'
  | 'moon'
  | 'threshold'
  | 'firstyear'
  | 'studio';

export type TemplatePalette = {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
  line: string;
  deep: string;
  glow: string;
};

export type Template = {
  slug: string;
  name: string;
  nativeName?: string;
  occasion: OccasionId;
  occasionLabel: string;
  mood: string;
  description: string;
  story: string;
  displayStyle: 'serif' | 'sans';
  motif: MotifId;
  featured: boolean;
  badge?: string;
  palette: TemplatePalette;
  preview: {
    eyebrow: string;
    title: string;
    subtitle: string;
    date: string;
    venue: string;
  };
};

export const TEMPLATES: Template[] = [
  {
    slug: 'gulmohar',
    name: 'Gulmohar',
    nativeName: 'गुलमोहर',
    occasion: 'wedding',
    occasionLabel: 'Wedding',
    mood: 'Sun-warmed ivory, vermilion, a courtyard in bloom.',
    description:
      'An editorial wedding invitation built around a flowering arch, generous serif type and the warm red of a Jaipur afternoon.',
    story:
      'Designed for the couple who want their invite to read like the first page of a book — not a template. Gulmohar pairs a theatrical display face with hand-drawn florals and an editorial rhythm that lets every ritual breathe.',
    displayStyle: 'serif',
    motif: 'gulmohar',
    featured: true,
    badge: 'Most loved',
    palette: {
      bg: '#F7EEE0',
      surface: '#FCF7ED',
      ink: '#2E1A12',
      muted: '#7D6353',
      accent: '#B83A2B',
      accent2: '#D89A3C',
      line: '#DFCDB5',
      deep: '#3B1B13',
      glow: '#EFD9B8'
    },
    preview: {
      eyebrow: 'Together with their families',
      title: 'Aarav & Meher',
      subtitle: 'request the honour of your presence',
      date: '14 December 2026',
      venue: 'The Courtyard, Jaipur'
    }
  },
  {
    slug: 'noor',
    name: 'Noor',
    nativeName: 'नूर',
    occasion: 'nikah',
    occasionLabel: 'Nikah',
    mood: 'Indigo night, brass geometry, quiet devotion.',
    description:
      'A nikah invitation shaped by Mughal geometry and deep indigo — luminous, restrained, and unmistakably intimate.',
    story:
      'Noor draws its rhythm from jaali screens and the hush before a dua. Fine brass rules, star-cut ornament and a serif that feels inscribed rather than typed make it a design for gatherings of the heart.',
    displayStyle: 'serif',
    motif: 'noor',
    featured: true,
    palette: {
      bg: '#F1ECE2',
      surface: '#FAF7F0',
      ink: '#151D33',
      muted: '#6B6A70',
      accent: '#28375C',
      accent2: '#AE894E',
      line: '#D5C8B0',
      deep: '#10182C',
      glow: '#E8D6B0'
    },
    preview: {
      eyebrow: 'Bismillah',
      title: 'Zoya & Faiz',
      subtitle: 'invite you to their nikah',
      date: '21 November 2026',
      venue: 'Haveli Noor, Hyderabad'
    }
  },
  {
    slug: 'saanjh',
    name: 'Saanjh',
    nativeName: 'साँझ',
    occasion: 'engagement',
    occasionLabel: 'Engagement',
    mood: 'Sage dusk, clay, the soft ache of almost.',
    description:
      'A tender engagement invite that borrows the palette of an evening garden — sage, clay and fading light.',
    story:
      'Saanjh is built for the in-between: the ring, the yes, the quiet look across a room. Layered arches, loose botanical linework and a slow reveal make the invitation feel like a memory already forming.',
    displayStyle: 'serif',
    motif: 'saanjh',
    featured: true,
    palette: {
      bg: '#F0EDE2',
      surface: '#F9F7EE',
      ink: '#282D22',
      muted: '#6F7464',
      accent: '#68705A',
      accent2: '#BF815B',
      line: '#D3CFBF',
      deep: '#30382A',
      glow: '#DFD3B9'
    },
    preview: {
      eyebrow: 'A new chapter',
      title: 'Ira & Kabir',
      subtitle: 'are getting engaged',
      date: '7 February 2027',
      venue: 'Sunder Nursery, Delhi'
    }
  },
  {
    slug: 'mango-season',
    name: 'Mango Season',
    nativeName: 'आम का मौसम',
    occasion: 'birthday',
    occasionLabel: 'Birthday',
    mood: 'Marigold, mango green, a cake with too many candles.',
    description:
      'A birthday invitation with the energy of summer holidays: fat type, fruit-bowl colours and a little joyful chaos.',
    story:
      'Mango Season is an ode to childhood birthdays — paper streamers, cousins arriving in batches, the good kind of noise. It is playful without being childish, so it works just as well for a 40th as a 4th.',
    displayStyle: 'sans',
    motif: 'mango',
    featured: true,
    badge: 'New',
    palette: {
      bg: '#FFF2D6',
      surface: '#FFF9EB',
      ink: '#20233D',
      muted: '#71694F',
      accent: '#E0642C',
      accent2: '#2E8B64',
      line: '#E8D2A6',
      deep: '#242748',
      glow: '#F8CD6E'
    },
    preview: {
      eyebrow: 'You are invited to',
      title: 'Maya turns 7',
      subtitle: 'bring a wish, leave with cake',
      date: '3 May 2027',
      venue: 'The Garden Room, Mumbai'
    }
  },
  {
    slug: 'paper-moon',
    name: 'Paper Moon',
    nativeName: 'चाँद',
    occasion: 'anniversary',
    occasionLabel: 'Anniversary',
    mood: 'Rosewood ink, old paper, one moon between two names.',
    description:
      'An anniversary invite with the intimacy of a letter you kept — rosewood, blush and a single paper moon.',
    story:
      'Paper Moon celebrates the years rather than the day. Its composition has the hush of a pressed flower and the confidence of a long marriage: two names, one orbit, room for everything unsaid.',
    displayStyle: 'serif',
    motif: 'moon',
    featured: true,
    palette: {
      bg: '#F2E8E0',
      surface: '#FAF3ED',
      ink: '#2D1F1F',
      muted: '#7B6661',
      accent: '#8D4848',
      accent2: '#C3A36B',
      line: '#DCC8BF',
      deep: '#3A2626',
      glow: '#EAD7CA'
    },
    preview: {
      eyebrow: 'Twenty-five years',
      title: 'Neel & Asha',
      subtitle: 'invite you to celebrate',
      date: '18 January 2027',
      venue: 'The Old House, Goa'
    }
  },
  {
    slug: 'house-of-new',
    name: 'House of New',
    nativeName: 'नया घर',
    occasion: 'housewarming',
    occasionLabel: 'Housewarming',
    mood: 'Terracotta, lime wash, the scent of fresh marigold.',
    description:
      'A housewarming invite that feels like a threshold: terracotta arches, a warm welcome and room for a hundred feet.',
    story:
      'House of New takes its structure from old haveli doorways and its colour from a freshly painted wall. It is designed for griha pravesh, for first dinners, and for the moment a house finally sounds like a home.',
    displayStyle: 'serif',
    motif: 'threshold',
    featured: false,
    palette: {
      bg: '#F2E9DA',
      surface: '#FBF5E9',
      ink: '#2E281D',
      muted: '#776955',
      accent: '#A4542F',
      accent2: '#68785A',
      line: '#DCCAB1',
      deep: '#3C2417',
      glow: '#E6D0AC'
    },
    preview: {
      eyebrow: 'Griha Pravesh',
      title: 'The New Sharma House',
      subtitle: 'come break a coconut with us',
      date: '9 April 2027',
      venue: '12 Neem Lane, Lucknow'
    }
  },
  {
    slug: 'the-first-year',
    name: 'The First Year',
    nativeName: 'पहला साल',
    occasion: 'baby-shower',
    occasionLabel: 'Baby shower',
    mood: 'Powder teal, butter yellow, the softest possible world.',
    description:
      'A godh bharai invitation with cloud-soft colour, tiny stars and the feeling of a room full of aunties blessing a mother.',
    story:
      'The First Year is for the wait before the name. Soft geometry, generous whitespace and a gentle type pairing make it a calm, joyful invitation — for baby showers, anniversaries of firsts, or naming ceremonies.',
    displayStyle: 'serif',
    motif: 'firstyear',
    featured: false,
    palette: {
      bg: '#F1F2EA',
      surface: '#FAFBF5',
      ink: '#2A3938',
      muted: '#6E7D79',
      accent: '#739B94',
      accent2: '#DDB45F',
      line: '#D5D8CB',
      deep: '#2F4644',
      glow: '#E8E6CF'
    },
    preview: {
      eyebrow: 'A little one is on the way',
      title: 'Godh Bharai',
      subtitle: 'for our favourite mother-to-be',
      date: '22 August 2027',
      venue: 'Sunlit House, Bengaluru'
    }
  },
  {
    slug: 'studio-27',
    name: 'Studio 27',
    nativeName: 'स्टूडियो',
    occasion: 'corporate',
    occasionLabel: 'Corporate',
    mood: 'Graphite, electric blue, a serif that means business.',
    description:
      'A corporate celebration invite with gallery-grade restraint: a grid, a bold number and not one unnecessary flourish.',
    story:
      'Studio 27 is for launches, annual days and founder dinners — the events where taste is part of the message. A strict grid, a single electric accent and confident typography keep it sharp from inbox to entrance.',
    displayStyle: 'sans',
    motif: 'studio',
    featured: false,
    badge: 'New',
    palette: {
      bg: '#EFEDE7',
      surface: '#F8F7F3',
      ink: '#181816',
      muted: '#6E6E67',
      accent: '#3051E8',
      accent2: '#C8E94D',
      line: '#D3D0C7',
      deep: '#111110',
      glow: '#DDD9CC'
    },
    preview: {
      eyebrow: 'Katha presents',
      title: 'The Long Table',
      subtitle: 'an evening for people who build',
      date: '12 September 2026',
      venue: 'Warehouse 9, Mumbai'
    }
  }
];

export type Occasion = {
  slug: OccasionId;
  name: string;
  nativeName: string;
  line: string;
  description: string;
  templateSlug: string;
  templateName: string;
};

export const OCCASIONS: Occasion[] = [
  {
    slug: 'wedding',
    name: 'Weddings',
    nativeName: 'शादी',
    line: 'One link for every ritual, every guest, every branch of the family.',
    description:
      'Mehndi to vidaai, managed from one page. Personalised guest links, meal preferences, a live schedule, and a wish wall that keeps every blessing.',
    templateSlug: 'gulmohar',
    templateName: 'Gulmohar'
  },
  {
    slug: 'nikah',
    name: 'Nikah',
    nativeName: 'निकाह',
    line: 'Quiet devotion, beautifully held.',
    description:
      'An invitation with the grace of a dua — RSVP, family groups and two languages living together without clutter.',
    templateSlug: 'noor',
    templateName: 'Noor'
  },
  {
    slug: 'engagement',
    name: 'Engagements',
    nativeName: 'सगाई',
    line: 'For the yes that started everything.',
    description:
      'A tender page for the ring, the families and the photos. Collect blessings and manage the guest list before the wedding planning begins.',
    templateSlug: 'saanjh',
    templateName: 'Saanjh'
  },
  {
    slug: 'birthday',
    name: 'Birthdays',
    nativeName: 'जन्मदिन',
    line: 'From first birthdays to fiftieths, with the right amount of cake.',
    description:
      'Celebrations at every age — playful for kids, elegant for milestone years. RSVPs, meal notes and a moderated wish wall for the things everyone wants to say.',
    templateSlug: 'mango-season',
    templateName: 'Mango Season'
  },
  {
    slug: 'anniversary',
    name: 'Anniversaries',
    nativeName: 'सालगिरह',
    line: 'For the years that deserve their own page.',
    description:
      'Paper anniversaries, silver, gold — invite the people who were there for all of it. Add your story, the memories that matter and a gifting fund.',
    templateSlug: 'paper-moon',
    templateName: 'Paper Moon'
  },
  {
    slug: 'baby-shower',
    name: 'Baby showers',
    nativeName: 'गोद भराई',
    line: 'A soft landing for a very big beginning.',
    description:
      'Godh bharai and baby showers with gentle design, a clear lunch plan, and space for every auntie to leave a blessing.',
    templateSlug: 'the-first-year',
    templateName: 'The First Year'
  },
  {
    slug: 'housewarming',
    name: 'Housewarmings',
    nativeName: 'गृह प्रवेश',
    line: 'A warm threshold and a guest list to match.',
    description:
      'Griha pravesh, first dinners and new-city beginnings. Share the map, collect dietary notes and keep track of who’s coming for lunch.',
    templateSlug: 'house-of-new',
    templateName: 'House of New'
  },
  {
    slug: 'corporate',
    name: 'Corporate',
    nativeName: 'कंपनी',
    line: 'Launch nights, annual days and founder dinners that look the part.',
    description:
      'Polished event pages for teams: a clear agenda, venue details, RSVP tracking, attendee check-in and an exportable guest list.',
    templateSlug: 'studio-27',
    templateName: 'Studio 27'
  }
];

export const DEFAULT_TEMPLATE = 'gulmohar';

export function getTemplate(slug: string): Template {
  return TEMPLATES.find((template) => template.slug === slug) ?? TEMPLATES[0];
}

export function getOccasion(slug: string): Occasion | undefined {
  return OCCASIONS.find((occasion) => occasion.slug === slug);
}

export const EVENT_TYPE_LABELS: Record<string, string> = {
  WEDDING: 'Wedding',
  NIKAH: 'Nikah',
  ENGAGEMENT: 'Engagement',
  BIRTHDAY: 'Birthday',
  ANNIVERSARY: 'Anniversary',
  BABY_SHOWER: 'Baby shower',
  HOUSEWARMING: 'Housewarming',
  CORPORATE: 'Corporate event',
  OTHER: 'Celebration'
};

export const EVENT_TYPES = OCCASIONS.map((occasion) => ({
  value: occasion.slug.toUpperCase().replace('-', '_'),
  label: EVENT_TYPE_LABELS[occasion.slug.toUpperCase().replace('-', '_')] ?? occasion.name,
  templateSlug: occasion.templateSlug
}));

export function eventTypeLabel(value: string) {
  return EVENT_TYPE_LABELS[value.toUpperCase()] ?? 'Celebration';
}

export function templateForEventType(value: string) {
  const match = OCCASIONS.find(
    (occasion) => occasion.slug.toUpperCase().replace('-', '_') === value.toUpperCase()
  );
  return match?.templateSlug ?? DEFAULT_TEMPLATE;
}
