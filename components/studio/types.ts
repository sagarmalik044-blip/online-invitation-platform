export type StudioAgendaItem = {
  time: string;
  title: string;
  note?: string;
};

export type StudioForm = {
  title: string;
  type: string;
  tagline: string;
  hosts: string;
  story: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  venueName: string;
  address: string;
  city: string;
  mapUrl: string;
  language: string;
  templateSlug: string;
  eyebrow: string;
  message: string;
  quote: string;
  dressCode: string;
  hashtag: string;
  agenda: StudioAgendaItem[];
  allowRsvp: boolean;
  allowWishes: boolean;
  allowGifts: boolean;
  rsvpDeadline: string;
};
