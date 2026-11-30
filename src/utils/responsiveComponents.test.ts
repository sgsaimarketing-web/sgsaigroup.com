import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContentProvider } from '../context/ContentContext.tsx';
import { Expertise } from '../components/Expertise.tsx';
import { Contact } from '../components/Contact.tsx';

test('Expertise removes repeated per-card CTAs, preserves accessible cards, and renders one shared CTA row', () => {
  const html = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(Expertise, {})
    )
  );

  // Repeated per-card CTAs removed
  assert.equal(html.includes('View Work →'), false);
  assert.equal(html.includes('Start a Project →'), false);

  // All six capability cards remain informational and accessible
  const articleCount = (html.match(/<article\b/g) || []).length;
  assert.equal(articleCount, 6);
  for (let idx = 0; idx < 6; idx += 1) {
    assert.ok(html.includes(`aria-labelledby="expertise-capability-title-${idx}"`));
    assert.ok(html.includes(`aria-describedby="expertise-capability-desc-${idx}"`));
  }
  assert.ok(html.includes('focus-visible:ring-2'));

  // Exactly one shared CTA row with exact labels and destinations
  const viewSelectedWorkMatches = html.match(/href="#our-work"[^>]*><span>View Selected Work<\/span>/g) || [];
  const discussProjectMatches = html.match(/href="#contact"[^>]*><span>Discuss Your Project<\/span>/g) || [];
  assert.equal(viewSelectedWorkMatches.length, 1);
  assert.equal(discussProjectMatches.length, 1);
  assert.ok(html.includes('aria-label="Expertise section actions"'));
});

test('Contact form enforces single-column <= 640px layout, full-width min-w-0/box-border controls, and >= 44px touch targets', () => {
  const html = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(Contact, {})
    )
  );

  // Uses min-[641px]:grid-cols-2 instead of sm:grid-cols-2 so width === 640px remains single-column
  assert.equal(html.includes('sm:grid-cols-2'), false);
  assert.ok(html.includes('contact-channel-grid'));
  assert.ok(html.includes('contact-form-grid'));
  assert.ok(html.includes('min-[641px]:grid-cols-2'));

  // Channel buttons stack full-width on mobile with >=44px touch target
  assert.ok(html.includes('WhatsApp Enquiry'));
  assert.ok(html.includes('Email Directly'));
  assert.ok(html.includes('contact-form-channel-btn w-full min-w-0 box-border'));
  assert.ok(html.includes('min-h-[44px]'));

  // All 6 fields present with full-width, min-w-0, max-w-full, box-border, and touch target heights
  for (const id of ['name', 'email', 'phoneOrWhatsapp', 'service', 'engagementPathway', 'message']) {
    assert.ok(html.includes(`id="${id}"`), `Missing field #${id}`);
  }
  assert.ok(html.includes('min-h-[46px]'));
  assert.ok(html.includes('min-h-[96px]'));
  assert.ok(html.includes('min-h-[48px]'));
  assert.ok(html.includes('w-full min-w-0 max-w-full box-border'));

  // Global CSS rules in src/index.css reinforce <= 640px single-column and box-sizing
  const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.ok(css.includes('@media (max-width: 640px)'));
  assert.ok(css.includes('grid-template-columns: minmax(0, 1fr) !important;'));
  assert.ok(css.includes('min-width: 0;'));
  assert.ok(css.includes('box-sizing: border-box;'));
});
