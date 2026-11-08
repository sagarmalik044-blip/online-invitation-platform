import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TEMPLATE,
  EVENT_TYPES,
  OCCASIONS,
  TEMPLATES,
  eventTypeLabel,
  getOccasion,
  getTemplate,
  templateForEventType
} from '@/lib/templates';

describe('template and occasion catalogue', () => {
  it('ships eight distinct templates', () => {
    expect(TEMPLATES).toHaveLength(8);
    expect(new Set(TEMPLATES.map((template) => template.slug)).size).toBe(8);
    for (const template of TEMPLATES) {
      expect(template.name.length).toBeGreaterThan(1);
      expect(template.description.length).toBeGreaterThan(40);
      expect(template.story.length).toBeGreaterThan(60);
      expect(template.palette.bg).toMatch(/^#[0-9A-F]{6}$/i);
      expect(template.palette.accent).toMatch(/^#[0-9A-F]{6}$/i);
      expect(template.preview.title.length).toBeGreaterThan(2);
    }
  });

  it('covers every supported occasion', () => {
    expect(OCCASIONS).toHaveLength(8);
    expect(new Set(OCCASIONS.map((occasion) => occasion.slug)).size).toBe(8);
    expect(EVENT_TYPES).toHaveLength(8);
    for (const occasion of OCCASIONS) {
      expect(getTemplate(occasion.templateSlug).occasion).toBe(occasion.slug);
      expect(templateForEventType(occasion.slug.toUpperCase().replace('-', '_'))).toBe(
        occasion.templateSlug
      );
    }
  });

  it('resolves unknown values safely', () => {
    expect(getTemplate('does-not-exist').slug).toBe(DEFAULT_TEMPLATE);
    expect(getOccasion('does-not-exist')).toBeUndefined();
    expect(templateForEventType('POTLUCK')).toBe(DEFAULT_TEMPLATE);
    expect(eventTypeLabel('BABY_SHOWER')).toBe('Baby shower');
    expect(eventTypeLabel('UNKNOWN')).toBe('Celebration');
  });

  it('gives every event type a human label', () => {
    for (const type of EVENT_TYPES) {
      expect(type.label.length).toBeGreaterThan(2);
      expect(eventTypeLabel(type.value)).toBe(type.label);
    }
  });
});
