import { Hono } from 'hono';
// The real P5-03 skeleton app (`/healthz`) is mounted unchanged. The three journey
// routes below are TEST HARNESS ONLY: they stand in for the P5-06/P5-17 product routes
// (create event, guest view, RSVP) so the Playwright/axe/visual/Lighthouse/k6 layers can
// run before those routes exist. They are in-memory and synthetic; they are not product
// code and must be replaced by the real /v1 routes when P5-06 lands.
import { app as skeletonApp } from '../../apps/api/src/index.ts';

export interface HarnessEvent {
  id: string;
  slug: string;
  title: string;
  token: string;
  rsvps: Array<{ name: string; at: string }>;
}

export interface HarnessEventView {
  id: string;
  title: string;
  guestPath: string;
}

const titleMaxLength = 120;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function pageShell(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>
      :root { color-scheme: light; }
      body { margin: 0; background: #faf7f2; color: #16130f; font: 16px/1.5 system-ui, sans-serif; }
      main { max-width: 32rem; margin: 0 auto; padding: 3rem 1.25rem; }
      h1 { font-size: 1.75rem; line-height: 1.2; margin: 0 0 0.75rem; }
      p { margin: 0 0 1.5rem; }
      label { display: block; font-weight: 600; margin-bottom: 0.35rem; }
      input { box-sizing: border-box; width: 100%; padding: 0.6rem 0.7rem; font: inherit;
        border: 2px solid #16130f; border-radius: 0.4rem; background: #ffffff; color: #16130f; }
      button { margin-top: 1rem; padding: 0.65rem 1.4rem; font: inherit; font-weight: 600;
        color: #ffffff; background: #7a1f1f; border: 2px solid #7a1f1f; border-radius: 0.4rem; }
      a { color: #7a1f1f; }
    </style>
  </head>
  <body>
    <main>${body}</main>
  </body>
</html>`;
}

function guestPage(event: HarnessEvent): string {
  return pageShell(
    `${event.title} — invitation`,
    `<h1>${escapeHtml(event.title)}</h1>
      <p>You are invited. Please tell the host whether you can come.</p>
      <form method="post" action="/g/${encodeURIComponent(event.slug)}/${encodeURIComponent(event.token)}/rsvp">
        <label for="guest-name">Your name</label>
        <input id="guest-name" name="name" type="text" autocomplete="name" required maxlength="80" />
        <button type="submit">RSVP</button>
      </form>`,
  );
}

function thankYouPage(event: HarnessEvent, guestName: string): string {
  return pageShell(
    `Thank you — ${event.title}`,
    `<h1>Thank you, ${escapeHtml(guestName)}</h1>
      <p>Your RSVP for ${escapeHtml(event.title)} is recorded.</p>`,
  );
}

function notFoundPage(): string {
  return pageShell('Not found', '<h1>Invitation not found</h1><p>This link is not valid.</p>');
}

export function createHarnessApp(): Hono {
  const app = new Hono();
  const events = new Map<string, HarnessEvent>();

  // Mount the real skeleton app (health, and anything future cards add) under its own paths.
  app.route('/', skeletonApp);

  app.post('/v1/events', async (c) => {
    const payload: { title?: unknown } = await c.req.json<{ title?: unknown }>().catch(() => ({}));
    const title = typeof payload.title === 'string' ? payload.title.trim() : '';
    if (title.length === 0 || title.length > titleMaxLength) {
      return c.json(
        { error: { code: 'VALIDATION', message: 'title must be 1..120 characters' } },
        400,
      );
    }
    const event: HarnessEvent = {
      id: crypto.randomUUID(),
      slug: `harness-${crypto.randomUUID().slice(0, 8)}`,
      title,
      token: crypto.randomUUID(),
      rsvps: [],
    };
    events.set(event.id, event);
    const view: HarnessEventView = {
      id: event.id,
      title: event.title,
      guestPath: `/g/${event.slug}/${event.token}`,
    };
    return c.json(view, 201);
  });

  app.get('/g/:slug/:token', (c) => {
    const event = [...events.values()].find(
      (candidate) =>
        candidate.slug === c.req.param('slug') && candidate.token === c.req.param('token'),
    );
    if (!event) {
      return c.html(notFoundPage(), 404);
    }
    return c.html(guestPage(event));
  });

  app.post('/g/:slug/:token/rsvp', async (c) => {
    const event = [...events.values()].find(
      (candidate) =>
        candidate.slug === c.req.param('slug') && candidate.token === c.req.param('token'),
    );
    if (!event) {
      return c.html(notFoundPage(), 404);
    }
    const form = await c.req.formData();
    const name = String(form.get('name') ?? '').trim();
    if (name.length === 0 || name.length > 80) {
      return c.html(pageShell('Invalid RSVP', '<h1>Please enter your name</h1>'), 400);
    }
    event.rsvps.push({ name, at: new Date().toISOString() });
    return c.html(thankYouPage(event, name));
  });

  app.get('/v1/events/:id/rsvps', (c) => {
    const event = events.get(c.req.param('id'));
    if (!event) {
      return c.json({ error: { code: 'NOT_FOUND', message: 'event not found' } }, 404);
    }
    return c.json({ id: event.id, title: event.title, rsvps: event.rsvps });
  });

  return app;
}
