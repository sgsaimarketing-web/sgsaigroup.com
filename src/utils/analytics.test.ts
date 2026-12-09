import assert from 'node:assert/strict';
import test from 'node:test';
import {
  initializeAnalyticsTags,
  resetAnalyticsDedupeForTests,
  resolveAnalyticsConfigWithEnv,
  sanitizeAnalyticsParams,
  setRuntimeAnalyticsEnvConfig,
  trackConversionEvent,
  trackPageView,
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
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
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
      if (prevNodeEnv === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = prevNodeEnv;
      }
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

test('trackPageView deduplicates consecutive routes, configures GA4 with send_page_view: false, and emits all site funnel events cleanly', () => {
  const env = setupBrowserGlobals();
  resetAnalyticsDedupeForTests();

  try {
    updateConsentState('granted');
    env.gtagCalls.length = 0;
    env.dataLayer.length = 0;

    initializeAnalyticsTags({
      ga4MeasurementId: 'G-TEST123456',
      consentBannerEnabled: true,
    });

    const configCall = env.gtagCalls.find(
      (args) => args[0] === 'config' && args[1] === 'G-TEST123456'
    );
    assert.ok(configCall, 'Expected GA4 config call');
    assert.deepEqual(configCall?.[2], { send_page_view: false });

    // Repeating same pathname + hash must be deduplicated
    assert.equal(trackPageView('/', ''), false);
    assert.equal(trackPageView('/privacy', ''), true);
    assert.equal(trackPageView('/privacy', ''), false);

    // GTM container takes priority over GA4 when configured
    resetAnalyticsDedupeForTests();
    env.gtagCalls.length = 0;
    env.dataLayer.length = 0;
    initializeAnalyticsTags({
      ga4MeasurementId: 'G-TEST123456',
      gtmContainerId: 'GTM-TEST999',
      consentBannerEnabled: true,
    });
    assert.equal(
      env.gtagCalls.some((args) => args[0] === 'config' && args[1] === 'G-TEST123456'),
      false
    );
    assert.equal(trackPageView('/privacy', ''), true);
    assert.ok(
      env.dataLayer.some(
        (entry) =>
          typeof entry === 'object' &&
          entry !== null &&
          (entry as Record<string, unknown>).event === 'virtual_page_view'
      )
    );

    // Verify all newly added non-PII events
    assert.equal(trackConversionEvent('hero_cta_click', { cta_name: 'discuss_your_project' }), true);
    assert.equal(trackConversionEvent('nirae_cta_click', { cta_name: 'explore_nirae_systems' }), true);
    assert.equal(trackConversionEvent('portfolio_tab_view', { portfolio_category: 'ai-systems' }), true);
    assert.equal(trackConversionEvent('portfolio_case_open', { project_slug: 'finance-portal' }), true);
    assert.equal(trackConversionEvent('portfolio_video_play', { project_slug: 'biho-festive-campaign' }), true);
    assert.equal(trackConversionEvent('whatsapp_click', { placement: 'footer' }), true);
    assert.equal(trackConversionEvent('email_click', { placement: 'contact' }), true);
    assert.equal(trackConversionEvent('complimentary_audit_click', { placement: 'contact_audit_panel' }), true);
    assert.equal(trackConversionEvent('contact_form_submit_success', { service_category: 'Digital Marketing' }), true);
    assert.equal(trackConversionEvent('contact_form_submit_error', { service_category: 'Digital Marketing' }), true);
  } finally {
    resetAnalyticsDedupeForTests();
    env.restore();
  }
});

test('Consent Mode v2 fires default once before update, and runtime GA4/GTM hydration initializes tags cleanly', () => {
  const env = setupBrowserGlobals();
  resetAnalyticsDedupeForTests();

  try {
    setRuntimeAnalyticsEnvConfig({ gaMeasurementId: 'G-RUNTIME999' });
    const resolved = resolveAnalyticsConfigWithEnv({ ga4MeasurementId: '' });
    assert.equal(resolved.ga4MeasurementId, 'G-RUNTIME999');

    initializeAnalyticsTags({ ga4MeasurementId: '', consentBannerEnabled: true });
    const defaultCountBefore = env.gtagCalls.filter(
      (args) => args[0] === 'consent' && args[1] === 'default'
    ).length;
    assert.equal(defaultCountBefore, 1);

    updateConsentState('granted');
    const defaultCountAfter = env.gtagCalls.filter(
      (args) => args[0] === 'consent' && args[1] === 'default'
    ).length;
    const updateCalls = env.gtagCalls.filter(
      (args) => args[0] === 'consent' && args[1] === 'update'
    );
    assert.equal(defaultCountAfter, 1, 'consent default must only fire once');
    assert.equal(updateCalls.length, 1);
    assert.deepEqual(updateCalls[0][2], {
      analytics_storage: 'granted',
      ad_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'granted',
    });

    const configCall = env.gtagCalls.find(
      (args) => args[0] === 'config' && args[1] === 'G-RUNTIME999'
    );
    assert.ok(configCall, 'Expected runtime-hydrated GA4 measurement ID to initialize');
  } finally {
    resetAnalyticsDedupeForTests();
    env.restore();
  }
});

test('GTM-WM4RT2KF injects head script and body noscript iframe once without duplicate GA4 gtag.js, and emits all 13 requested events cleanly', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevDocument = (globalThis as { document?: unknown }).document;
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  resetAnalyticsDedupeForTests();

  const existingIds = new Set<string>();
  const appendedHeadNodes: Array<{ id?: string; src?: string; async?: boolean; tag?: string }> = [];
  const prependedBodyNodes: Array<{
    id?: string;
    tag?: string;
    children: Array<{ src?: string; height?: string; width?: string }>;
  }> = [];

  const createMockElement = (tagName: string) => {
    const el: {
      tag: string;
      id?: string;
      src?: string;
      async?: boolean;
      height?: string;
      width?: string;
      style: Record<string, string>;
      children: Array<{ src?: string; height?: string; width?: string }>;
      appendChild: (child: { src?: string; height?: string; width?: string }) => void;
    } = {
      tag: tagName,
      style: {},
      children: [],
      appendChild(child) {
        this.children.push(child);
      },
    };
    return el;
  };

  const dataLayer: unknown[] = [];
  const gtagCalls: unknown[][] = [];

  (globalThis as { document: unknown }).document = {
    title: 'SGS AI Marketing Malaysia',
    getElementById: (id: string) => (existingIds.has(id) ? { id } : null),
    createElement: createMockElement,
    head: {
      appendChild: (node: { id?: string; src?: string; async?: boolean; tag?: string }) => {
        if (node.id) existingIds.add(node.id);
        appendedHeadNodes.push(node);
      },
    },
    body: {
      prepend: (node: {
        id?: string;
        tag?: string;
        children: Array<{ src?: string; height?: string; width?: string }>;
      }) => {
        if (node.id) existingIds.add(node.id);
        prependedBodyNodes.push(node);
      },
    },
  };

  (globalThis as { window: unknown }).window = {
    location: { search: '', pathname: '/', origin: 'https://sgsaigroup.com' },
    localStorage: createStorageMock(),
    sessionStorage: createStorageMock(),
    dataLayer,
    gtag: (...args: unknown[]) => {
      gtagCalls.push(args);
      dataLayer.push(args);
    },
  };

  try {
    setRuntimeAnalyticsEnvConfig({ gtmContainerId: 'GTM-WM4RT2KF' });
    updateConsentState('granted');
    initializeAnalyticsTags({
      ga4MeasurementId: 'G-TEST123456',
      gtmContainerId: 'GTM-WM4RT2KF',
      consentBannerEnabled: true,
    });

    // Injects GTM script once into head and noscript iframe once at top of body; does not inject GA4 gtag.js
    assert.equal(appendedHeadNodes.length, 1);
    assert.equal(appendedHeadNodes[0].id, 'sgs-gtm-script');
    assert.equal(
      appendedHeadNodes[0].src,
      'https://www.googletagmanager.com/gtm.js?id=GTM-WM4RT2KF'
    );
    assert.equal(prependedBodyNodes.length, 1);
    assert.equal(prependedBodyNodes[0].id, 'sgs-gtm-noscript');
    assert.equal(
      prependedBodyNodes[0].children[0]?.src,
      'https://www.googletagmanager.com/ns.html?id=GTM-WM4RT2KF'
    );
    assert.equal(
      gtagCalls.some((args) => args[0] === 'config' && args[1] === 'G-TEST123456'),
      false
    );

    const requestedEvents: Array<[Parameters<typeof trackConversionEvent>[0], Record<string, string>]> = [
      ['discuss_project_click', { placement: 'hero_primary_cta' }],
      ['discover_nirae_click', { placement: 'hero_secondary_cta' }],
      ['showreel_open', { placement: 'hero_stage' }],
      ['showreel_video_select', { media_title: 'NIRAE AI' }],
      ['portfolio_tab_select', { portfolio_category: 'ai-systems' }],
      ['case_study_open', { project_slug: 'finance-portal' }],
      ['whatsapp_click', { placement: 'contact' }],
      ['email_click', { placement: 'contact' }],
      ['complimentary_audit_click', { placement: 'contact_audit_panel' }],
      ['nirae_compliance_click', { placement: 'nirae_section' }],
      ['enquiry_form_start', { engagement_pathway: 'start_and_build' }],
      ['enquiry_form_success', { enquiry_id: '550e8400-e29b-41d4-a716-446655440000' }],
      ['enquiry_form_error', { error_type: 'validation' }],
    ];

    for (const [ev, params] of requestedEvents) {
      const fired = trackConversionEvent(ev, {
        ...params,
        client_name: 'Redacted Client',
        email_address: 'redacted@example.com',
        telephone: '+60120000000',
        mobile: '+60120000000',
        phone_number: '+60120000000',
        service_brief: 'Confidential brief',
        enquiry_message: 'Confidential message',
      });
      assert.equal(fired, true, `Expected ${ev} to emit cleanly`);
      const pushed = dataLayer.find(
        (entry) =>
          typeof entry === 'object' &&
          entry !== null &&
          !Array.isArray(entry) &&
          (entry as Record<string, unknown>).event === ev
      ) as Record<string, unknown> | undefined;
      assert.ok(pushed, `Expected dataLayer event object for ${ev}`);
      assert.equal(pushed.client_name, undefined);
      assert.equal(pushed.email_address, undefined);
      assert.equal(pushed.telephone, undefined);
      assert.equal(pushed.mobile, undefined);
      assert.equal(pushed.phone_number, undefined);
      assert.equal(pushed.service_brief, undefined);
      assert.equal(pushed.enquiry_message, undefined);
    }
  } finally {
    resetAnalyticsDedupeForTests();
    (globalThis as { window?: unknown }).window = prevWindow;
    (globalThis as { document?: unknown }).document = prevDocument;
    if (prevNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = prevNodeEnv;
    }
  }
});



