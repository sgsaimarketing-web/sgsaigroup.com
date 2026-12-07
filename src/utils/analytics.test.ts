import assert from 'node:assert/strict';
import test from 'node:test';
import {
  initializeAnalyticsTags,
  resetAnalyticsDedupeForTests,
  resolveAnalyticsConfigWithEnv,
  sanitizeAnalyticsParams,
  trackConversionEvent,
  updateConsentState,
} from './analytics.ts';

function createStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, val: string) {
      store.set(key, String(val));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

function setupBrowserGlobals() {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevDocument = (globalThis as { document?: unknown }).document;
  const localStorage = createStorageMock();
  const sessionStorage = createStorageMock();
  const dataLayer: unknown[] = [];
  const gtagCalls: unknown[][] = [];

  const mockDocument = {
    getElementById: () => ({}),
    createElement: () => ({}),
    head: { appendChild: () => {} },
  };

  const mockWindow = {
    location: { search: '?utm_source=google&utm_medium=cpc', pathname: '/' },
    localStorage,
    sessionStorage,
    dataLayer,
    gtag: (...args: unknown[]) => {
      gtagCalls.push(args);
      dataLayer.push(args);
    },
  };

  (globalThis as { window: unknown }).window = mockWindow;
  (globalThis as { document: unknown }).document = mockDocument;

  return {
    gtagCalls,
    dataLayer,
    restore() {
      (globalThis as { window?: unknown }).window = prevWindow;
      (globalThis as { document?: unknown }).document = prevDocument;
    },
  };
}

test('sanitizeAnalyticsParams strips all PII keys including audit company/URL/challenge fields while preserving non-PII parameters', () => {
  const clean = sanitizeAnalyticsParams({
    name: 'Aiman',
    full_name: 'Aiman Hakim',
    email: 'aiman@company.com',
    phone: '+60123456789',
    phoneOrWhatsapp: '+60123456789',
    phone_or_whatsapp: '+60123456789',
    whatsapp: '+60123456789',
    message: 'Secret project brief',
    brief: 'Another brief',
    notes: 'Private notes',
    companyWebsite: 'https://example.com',
    companyName: 'Heritage Foods Sdn Bhd',
    company_name: 'Heritage Foods Sdn Bhd',
    publicBrandUrl: 'https://heritagefoods.my',
    public_brand_url: 'https://heritagefoods.my',
    websiteUrl: 'https://heritagefoods.my',
    auditChallenge: 'Positioning challenge',
    auditOutcome: 'Stronger B2B conversions',
    desiredOutcome: 'Growth',
    service_category: 'complimentary_brand_audit',
    lead_type: 'complimentary_brand_audit',
    engagement_pathway: 'start_and_build',
    enquiry_id: '550e8400-e29b-41d4-a716-446655440000',
    placement: 'contact_form_persisted',
  });

  assert.deepEqual(clean, {
    service_category: 'complimentary_brand_audit',
    lead_type: 'complimentary_brand_audit',
    engagement_pathway: 'start_and_build',
    enquiry_id: '550e8400-e29b-41d4-a716-446655440000',
    placement: 'contact_form_persisted',
  });
});

test('trackConversionEvent gates on consent, emits Ads conversion ONLY for deduplicated generate_lead, supports brand audit funnel events, and drops PII', () => {
  const env = setupBrowserGlobals();
  resetAnalyticsDedupeForTests();

  try {
    initializeAnalyticsTags({
      ga4MeasurementId: 'G-TEST123456',
      googleAdsId: 'AW-123456789',
      googleAdsConversionLabel: 'LeadConvLabel',
      consentBannerEnabled: true,
    });

    // Without consent granted, no conversion or audit event fires
    const blocked = trackConversionEvent('generate_lead', {
      enquiry_id: 'lead-before-consent',
      service_category: 'Digital Marketing',
    });
    assert.equal(blocked, false);
    assert.equal(
      trackConversionEvent('brand_audit_cta_click', { placement: 'contact_audit_panel' }),
      false
    );

    updateConsentState('granted');
    env.gtagCalls.length = 0;

    // Engagement & audit funnel events must NEVER trigger Google Ads 'conversion'
    const engaged = trackConversionEvent('contact_brief_prepared', {
      service_category: 'Digital Marketing',
      placement: 'contact_fallback_handoff',
    });
    assert.equal(engaged, true);
    assert.equal(
      trackConversionEvent('brand_audit_cta_click', {
        placement: 'contact_audit_panel',
        service_category: 'complimentary_brand_audit',
      }),
      true
    );
    assert.equal(
      trackConversionEvent('brand_audit_form_started', {
        service_category: 'complimentary_brand_audit',
      }),
      true
    );
    assert.equal(trackConversionEvent('whatsapp_enquiry_click', { placement: 'hero' }), true);
    assert.equal(trackConversionEvent('email_enquiry_click', { placement: 'contact' }), true);
    assert.equal(trackConversionEvent('consultation_cta_click', { placement: 'hero' }), true);
    assert.equal(trackConversionEvent('case_study_view', { project_id: 'biho' }), true);
    assert.equal(trackConversionEvent('showreel_play', { placement: 'hero' }), true);
    assert.equal(
      trackConversionEvent('select_work_category', {
        category_id: 'brand-campaigns',
        category_name: 'Brand & Campaigns',
      }),
      true
    );
    assert.equal(
      trackConversionEvent('open_case_study', {
        project_id: 'work-completion-inspection-system',
        project_name: 'Work Completion & Inspection System',
        category_id: 'ai-systems',
      }),
      true
    );
    assert.equal(
      trackConversionEvent('play_portfolio_video', {
        project_id: 'biho-festive-campaign',
        project_name: 'BIHO Food Brand & Festive Campaigns',
        category_id: 'brand-campaigns',
        media_title: 'BIHO Festive Campaign Film',
      }),
      true
    );
    assert.equal(
      trackConversionEvent('click_similar_project', {
        project_id: 'project-1796299705860',
        project_name: 'Berjaya Sewerage Corporate Profile',
        category_id: 'company-assets',
        service_category: 'Company Assets & Digital Presence',
      }),
      true
    );

    const engagementAdsConversions = env.gtagCalls.filter((args) => args[0] === 'event' && args[1] === 'conversion');
    assert.equal(engagementAdsConversions.length, 0);

    env.gtagCalls.length = 0;

    // Persisted audit generate_lead triggers both GA4 event (without PII) and Google Ads conversion once
    const leadSent = trackConversionEvent('generate_lead', {
      enquiry_id: '550e8400-e29b-41d4-a716-446655440000',
      lead_type: 'complimentary_brand_audit',
      engagement_pathway: 'start_and_build',
      service_category: 'complimentary_brand_audit',
      email: 'should-be-stripped@example.com',
      name: 'Should Be Stripped',
      companyName: 'Should Be Stripped Co',
      publicBrandUrl: 'https://should-be-stripped.example',
      auditChallenge: 'Should Be Stripped challenge',
    });
    assert.equal(leadSent, true);

    const leadEvent = env.gtagCalls.find((args) => args[0] === 'event' && args[1] === 'generate_lead');
    assert.ok(leadEvent);
    const leadPayload = leadEvent[2] as Record<string, unknown>;
    assert.equal(leadPayload.email, undefined);
    assert.equal(leadPayload.name, undefined);
    assert.equal(leadPayload.companyName, undefined);
    assert.equal(leadPayload.publicBrandUrl, undefined);
    assert.equal(leadPayload.auditChallenge, undefined);
    assert.equal(leadPayload.lead_type, 'complimentary_brand_audit');
    assert.equal(leadPayload.engagement_pathway, 'start_and_build');
    assert.equal(leadPayload.service_category, 'complimentary_brand_audit');
    assert.equal(leadPayload.utm_source, 'google');

    const adsConv = env.gtagCalls.filter((args) => args[0] === 'event' && args[1] === 'conversion');
    assert.equal(adsConv.length, 1);
    assert.deepEqual(adsConv[0][2], { send_to: 'AW-123456789/LeadConvLabel' });

    // Duplicate generate_lead for the same enquiry_id must be rejected
    const duplicateLead = trackConversionEvent('generate_lead', {
      enquiry_id: '550e8400-e29b-41d4-a716-446655440000',
      service_category: 'complimentary_brand_audit',
    });
    assert.equal(duplicateLead, false);
  } finally {
    resetAnalyticsDedupeForTests();
    env.restore();
  }
});

test('resolveAnalyticsConfigWithEnv supports VITE_GA_MEASUREMENT_ID fallback without overriding explicit CMS GA4 ID', () => {
  const prevEnvId = process.env.VITE_GA_MEASUREMENT_ID;
  try {
    process.env.VITE_GA_MEASUREMENT_ID = 'G-ENV1234567';
    const fromEnv = resolveAnalyticsConfigWithEnv({ ga4MeasurementId: '', consentBannerEnabled: true });
    assert.equal(fromEnv.ga4MeasurementId, 'G-ENV1234567');

    const explicit = resolveAnalyticsConfigWithEnv({
      ga4MeasurementId: 'G-CMS9999999',
      consentBannerEnabled: true,
    });
    assert.equal(explicit.ga4MeasurementId, 'G-CMS9999999');

    process.env.VITE_GA_MEASUREMENT_ID = 'invalid-token';
    const rejectedInvalid = resolveAnalyticsConfigWithEnv({ ga4MeasurementId: '' });
    assert.equal(rejectedInvalid.ga4MeasurementId, '');
  } finally {
    if (prevEnvId === undefined) {
      delete process.env.VITE_GA_MEASUREMENT_ID;
    } else {
      process.env.VITE_GA_MEASUREMENT_ID = prevEnvId;
    }
  }
});
