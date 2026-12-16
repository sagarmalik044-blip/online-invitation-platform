import { describe, expect, it } from 'vitest';
import { collectExternalLinks } from './links.ts';

/**
 * P6-04: the external-link walk over invitation content (ENDPOINT_CATALOGUE_R1 §6 line 112:
 * "External links outside the admin allow-list return `LINK_NOT_ALLOWED`"; MODULE_SPECS §10).
 * The allow-list verdict itself is tested in `../../../../tests/integration/invitations.integration.test.ts`
 * against `trust_safety.external_link_allowlist` and in `../trust-safety/links.test.ts`.
 */

describe('collectExternalLinks — every http(s) URL in any string of the host content', () => {
  it('finds the typed URL slots and links inside free text, sorted and deduplicated', () => {
    const content = {
      couple: { bride: { name: 'Meera' }, groom: { name: 'Aarav' } },
      venue: { name: 'Hall', address: '12 Lane', mapsUrl: 'https://maps.example.com/hall' },
      story: [
        { text: 'See https://maps.example.com/hall and http://plain.example.org/x.' },
        { text: 'Duplicate https://maps.example.com/hall again' },
      ],
      functions: [
        {
          id: 'haldi',
          venue: { mapsUrl: 'https://maps.example.com/haldi' },
        },
      ],
    };
    expect(collectExternalLinks(content)).toEqual([
      'http://plain.example.org/x',
      'https://maps.example.com/haldi',
      'https://maps.example.com/hall',
    ]);
  });

  it('trims trailing sentence punctuation and stops at quotes/brackets', () => {
    expect(
      collectExternalLinks({
        story: [{ text: '(see "https://maps.example.com/a", and <https://maps.example.com/b>!)' }],
      }),
    ).toEqual(['https://maps.example.com/a', 'https://maps.example.com/b']);
  });

  it('ignores non-http schemes and plain words, and walks arrays of strings', () => {
    expect(
      collectExternalLinks({
        story: [{ text: 'javascript:alert(1) mailto:a@b.c ftp://x.example.com maps.example.com' }],
        contacts: [{ name: 'https://maps.example.com/contact' }],
      }),
    ).toEqual(['https://maps.example.com/contact']);
  });

  it('returns [] for content without links', () => {
    expect(collectExternalLinks({ couple: { bride: { name: 'Meera' } }, functions: [] })).toEqual(
      [],
    );
  });
});
