// Minimal i18n (en + hi), extensible dictionary.
const dict: Record<string, Record<string, string>> = {
  en: {
    'cta.buy': 'Buy template', 'cta.customize': 'Customize', 'rsvp.yes': "Joyfully accepts",
    'invite.blessing': 'With the blessings of our families'
  },
  hi: {
    'cta.buy': 'टेम्पलेट खरीदें', 'cta.customize': 'कस्टमाइज़ करें', 'rsvp.yes': 'सहर्ष स्वीकार',
    'invite.blessing': 'अपने परिवार के आशीर्वाद के साथ'
  }
};
export function t(locale: string, key: string): string {
  return dict[locale]?.[key] ?? dict.en[key] ?? key;
}
export const LOCALES = ['en', 'hi'] as const;
