import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSubmissionHash,
  computeSubmissionWindow,
  escapeEmailHtml,
  isLocalDevHostname,
  isUuid,
  sanitizeSingleLineHeader,
  validateEnquiryPayload,
} from './enquiryValidation.ts';

test('validateEnquiryPayload accepts clean enquiry data and respects consent-gated UTM attribution', () => {
  const now = 1_750_000_000_000;

  const withConsent = validateEnquiryPayload(
    {
      name: 'Aiman Hakim',
      email: 'Aiman@Company.com.my',
      phoneOrWhatsapp: '+60 12-345 6789',
      engagementPathway: 'Grow & Scale',
      service: 'AI Video & Commercial Production',
      message: 'Need a 3-video launch campaign for our FMCG skincare range in Malaysia.',
      attributionConsent: true,
      sourcePage: '/?utm_source=google',
      utmSource: 'google',
      utmMedium: 'cpc',
      utmCampaign: 'my_video_search',
      companyWebsite: '',
      formLoadedAt: now - 5000,
    },
    now
  );

  assert.equal(withConsent.ok, true);
  if (!withConsent.ok) return;
  assert.equal(withConsent.record.email, 'aiman@company.com.my');
  assert.equal(withConsent.record.engagement_pathway, 'Grow & Scale');
  assert.equal(withConsent.record.utm_source, 'google');
  assert.equal(withConsent.record.source_page, '/?utm_source=google');

  const withoutConsent = validateEnquiryPayload(
    {
      name: 'Aiman Hakim',
      email: 'aiman@company.com.my',
      service: 'Brand Strategy & Creative',
      message: 'Interested in packaging overhaul for next quarter.',
      attributionConsent: false,
      sourcePage: '/?utm_source=google',
      utmSource: 'google',
      utmMedium: 'cpc',
      formLoadedAt: now - 5000,
    },
    now
  );

  assert.equal(withoutConsent.ok, true);
  if (!withoutConsent.ok) return;
  assert.equal(withoutConsent.record.utm_source, null);
  assert.equal(withoutConsent.record.utm_medium, null);
  assert.equal(withoutConsent.record.source_page, null);
});

test('validateEnquiryPayload rejects honeypot traps, rapid automated posts, and invalid fields', () => {
  const now = 1_750_000_000_000;

  const honeypot = validateEnquiryPayload(
    {
      name: 'Bot',
      email: 'bot@example.com',
      service: 'Digital Marketing',
      message: 'Automated spam message test here.',
      companyWebsite: 'https://spam-link.example',
      formLoadedAt: now - 5000,
    },
    now
  );
  assert.equal(honeypot.ok, false);
  if (!honeypot.ok) assert.equal(honeypot.code, 'SPAM_DETECTED');

  const tooFast = validateEnquiryPayload(
    {
      name: 'Fast Bot',
      email: 'fast@example.com',
      service: 'Digital Marketing',
      message: 'Automated fast submission test.',
      formLoadedAt: now - 400,
    },
    now
  );
  assert.equal(tooFast.ok, false);
  if (!tooFast.ok) assert.equal(tooFast.code, 'SPAM_DETECTED');

  const badFields = validateEnquiryPayload(
    {
      name: 'A',
      email: 'not-an-email',
      service: '',
      message: 'short',
      formLoadedAt: now - 5000,
    },
    now
  );
  assert.equal(badFields.ok, false);
  if (!badFields.ok) {
    assert.equal(badFields.code, 'VALIDATION_ERROR');
    assert.ok(badFields.fieldErrors?.name);
    assert.ok(badFields.fieldErrors?.email);
    assert.ok(badFields.fieldErrors?.message);
  }
});

test('computeSubmissionHash normalizes whitespace and casing deterministically', async () => {
  const h1 = await computeSubmissionHash({
    email: 'Lead@Brand.my',
    service_category: 'Brand Strategy & Creative',
    message: 'Launch   packaging   overhaul',
  });
  const h2 = await computeSubmissionHash({
    email: 'lead@brand.my',
    service_category: 'brand strategy & creative',
    message: 'Launch packaging overhaul',
  });

  assert.equal(h1.length, 64);
  assert.equal(h1, h2);
});

test('worker email/security helpers sanitize CRLF headers, escape HTML, detect localhost, and validate UUIDs', () => {
  assert.equal(computeSubmissionWindow(600_000), 1);
  assert.equal(computeSubmissionWindow(1_199_999), 1);
  assert.equal(computeSubmissionWindow(1_200_000), 2);

  assert.equal(sanitizeSingleLineHeader('Subject\r\nBcc: evil@attacker.com'), 'Subject Bcc: evil@attacker.com');
  assert.equal(escapeEmailHtml('<script>"test" & \'more\'</script>'), '&lt;script&gt;&quot;test&quot; &amp; &#39;more&#39;&lt;/script&gt;');

  assert.equal(isLocalDevHostname('localhost'), true);
  assert.equal(isLocalDevHostname('127.0.0.1'), true);
  assert.equal(isLocalDevHostname('sgsaigroup.com'), false);

  assert.equal(isUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isUuid('not-a-uuid'), false);
});
