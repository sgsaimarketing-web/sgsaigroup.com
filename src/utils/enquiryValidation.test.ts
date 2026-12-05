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
import {
  COMPLIMENTARY_AUDIT_PATHWAY,
  COMPLIMENTARY_AUDIT_SERVICE_LABEL,
  buildAuditEmailSubject,
  buildAuditWhatsAppMessage,
  buildEnquiryNotificationSubject,
  formatBrandAuditSummary,
  normalizePublicBrandPageUrl,
} from './brandAudit.ts';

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

test('validateEnquiryPayload validates unified Complimentary Brand & Digital Audit requests with optional phone and preserves legacy structured fallback', () => {
  const now = 1_750_000_000_000;

  const invalidAudit = validateEnquiryPayload(
    {
      name: 'Nurul Izzah',
      email: 'nurul@heritagefoods.com.my',
      service: COMPLIMENTARY_AUDIT_SERVICE_LABEL,
      phoneOrWhatsapp: 'not-a-phone',
      message: 'short',
      formLoadedAt: now - 5000,
    },
    now
  );

  assert.equal(invalidAudit.ok, false);
  if (!invalidAudit.ok) {
    assert.equal(invalidAudit.code, 'VALIDATION_ERROR');
    assert.ok(invalidAudit.fieldErrors?.phoneOrWhatsapp);
    assert.ok(invalidAudit.fieldErrors?.message);
  }

  const unifiedAuditWithoutPhone = validateEnquiryPayload(
    {
      name: 'Nurul Izzah',
      email: 'Nurul@HeritageFoods.com.my',
      phoneOrWhatsapp: '',
      engagementPathway: COMPLIMENTARY_AUDIT_PATHWAY,
      service: COMPLIMENTARY_AUDIT_SERVICE_LABEL,
      message:
        'Heritage Foods Sdn Bhd — https://heritagefoods.com.my and https://tiktok.com/@heritagefoodsmy. Looking to align retail packaging and digital discovery.',
      formLoadedAt: now - 5000,
    },
    now
  );

  assert.equal(unifiedAuditWithoutPhone.ok, true);
  if (!unifiedAuditWithoutPhone.ok) return;
  assert.equal(unifiedAuditWithoutPhone.record.service_category, 'Complimentary Brand & Digital Audit');
  assert.equal(unifiedAuditWithoutPhone.record.engagement_pathway, COMPLIMENTARY_AUDIT_PATHWAY);
  assert.equal(unifiedAuditWithoutPhone.record.phone_or_whatsapp, null);
  assert.ok(unifiedAuditWithoutPhone.record.message.includes('Heritage Foods Sdn Bhd'));

  const validLegacyStructuredAudit = validateEnquiryPayload(
    {
      name: 'Nurul Izzah',
      email: 'Nurul@HeritageFoods.com.my',
      phoneOrWhatsapp: '+60 12-888 1234',
      service: COMPLIMENTARY_AUDIT_SERVICE_LABEL,
      companyName: 'Heritage Foods Sdn Bhd',
      publicBrandUrl: 'tiktok.com/@heritagefoodsmy',
      auditChallenge: 'Brand identity and website conversion feel outdated compared with regional retail competitors.',
      auditOutcome: 'Clearer B2B positioning and stronger inbound retail buyer enquiries.',
      formLoadedAt: now - 5000,
    },
    now
  );

  assert.equal(validLegacyStructuredAudit.ok, true);
  if (!validLegacyStructuredAudit.ok) return;
  assert.equal(validLegacyStructuredAudit.record.service_category, 'Complimentary Brand & Digital Audit');
  assert.equal(validLegacyStructuredAudit.record.engagement_pathway, COMPLIMENTARY_AUDIT_PATHWAY);
  assert.ok(validLegacyStructuredAudit.record.message.includes('Complimentary 2-Page Brand & Digital Presence Audit'));
  assert.ok(validLegacyStructuredAudit.record.message.includes('Company or Brand:\nHeritage Foods Sdn Bhd'));
  assert.ok(validLegacyStructuredAudit.record.message.includes('https://tiktok.com/@heritagefoodsmy'));
  assert.ok(validLegacyStructuredAudit.record.message.includes('Desired Improvement:\nClearer B2B positioning'));
  assert.ok(validLegacyStructuredAudit.record.message.includes('Source Page:\nhttps://sgsaigroup.com/'));
});

test('brandAudit URL, WhatsApp message, and email subject helpers normalize public URLs and strip CRLF injection', () => {
  assert.equal(
    normalizePublicBrandPageUrl('https://www.company.com.my/about'),
    'https://www.company.com.my/about'
  );
  assert.equal(
    normalizePublicBrandPageUrl('linkedin.com/company/sgs-ai-marketing'),
    'https://linkedin.com/company/sgs-ai-marketing'
  );
  assert.equal(
    normalizePublicBrandPageUrl('shopee.com.my/heritagefoods'),
    'https://shopee.com.my/heritagefoods'
  );
  assert.equal(normalizePublicBrandPageUrl('javascript:alert(1)'), null);
  assert.equal(normalizePublicBrandPageUrl('data:text/html,xss'), null);
  assert.equal(normalizePublicBrandPageUrl('http://127.0.0.1:3000'), null);
  assert.equal(normalizePublicBrandPageUrl('http://localhost/test'), null);
  assert.equal(normalizePublicBrandPageUrl('not a url with spaces'), null);

  const summary = formatBrandAuditSummary({
    contactName: 'Daniel Tan',
    companyName: 'Meridian Logistics',
    email: 'daniel@meridian.my',
    phoneOrWhatsapp: '+60 11-2222 3333',
    publicBrandUrl: 'https://meridian.my',
    mainChallenge: 'Need unified corporate profile and digital credibility.',
  });
  assert.ok(summary.includes('Desired Improvement:\nNot specified'));

  const waText = buildAuditWhatsAppMessage({
    contactName: 'Daniel Tan',
    companyName: 'Meridian Logistics',
    email: 'daniel@meridian.my',
    phoneOrWhatsapp: '+60 11-2222 3333',
    publicBrandUrl: 'https://meridian.my',
    mainChallenge: 'Need unified corporate profile and digital credibility.',
  });
  assert.ok(
    waText.startsWith(
      'Hello SGS AI Marketing. I would like to request the Complimentary 2-Page Brand & Digital Presence Audit.'
    )
  );
  assert.ok(encodeURIComponent(waText).includes(encodeURIComponent('Meridian Logistics')));

  assert.equal(
    buildAuditEmailSubject('Meridian\r\nBcc: evil@example.com'),
    'Complimentary Brand Audit Request — Meridian Bcc: evil@example.com'
  );

  assert.equal(
    buildEnquiryNotificationSubject({
      name: 'Daniel Tan',
      service_category: 'Complimentary Brand & Digital Audit',
      message: summary,
    }),
    'Complimentary Brand Audit Request — Meridian Logistics'
  );
  assert.equal(
    buildEnquiryNotificationSubject({
      name: 'Daniel Tan',
      service_category: 'Brand Strategy & Creative',
      message: 'General enquiry message',
    }),
    'New Website Enquiry: Brand Strategy & Creative (Daniel Tan)'
  );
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
