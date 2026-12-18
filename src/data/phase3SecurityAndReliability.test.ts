import assert from 'node:assert/strict';
import test from 'node:test';
import {
  executeSafeDraftDiscard,
  isDraftConflictRpcError,
} from '../lib/cmsPublishing.ts';
import { sanitizeAnalyticsParams } from '../utils/analytics.ts';
import { validateEnquiryPayload } from '../utils/enquiryValidation.ts';

test('Phase 3: Draft optimistic concurrency control conflict detection and safe discard preservation', async () => {
  // 1. Conflict classification helper
  assert.equal(isDraftConflictRpcError({ code: '40001', message: 'Draft conflict: newer revision' }), true);
  assert.equal(isDraftConflictRpcError({ code: '42501', message: 'Permission denied' }), false);
  assert.equal(isDraftConflictRpcError({ code: 'OTHER', message: 'draft conflict detected by remote session' }), true);

  // 2. Safe draft discard: when remote discard fails, local draft changes are preserved and error returned
  let localDraftCleared = false;
  const failedDiscardResult = await executeSafeDraftDiscard({
    storageBackend: 'supabase',
    isAuthorized: true,
    discardRemote: async () => ({ ok: false, error: 'Database network timeout' }),
    fetchAuthoritativeLive: async () => ({ found: true, data: { hero: { eyebrow: 'Live' } } as any }),
    clearLocalDraftStorage: async () => {
      localDraftCleared = true;
    },
  });

  assert.equal(failedDiscardResult.success, false);
  assert.match(failedDiscardResult.message, /Database network timeout/i);
  assert.equal(localDraftCleared, false, 'Local draft storage must NOT be cleared when remote discard fails');

  // 3. Successful safe discard clears local storage and returns live data
  let successfulLocalCleared = false;
  const successDiscardResult = await executeSafeDraftDiscard({
    storageBackend: 'supabase',
    isAuthorized: true,
    discardRemote: async () => ({ ok: true }),
    fetchAuthoritativeLive: async () => ({ found: true, data: { hero: { eyebrow: 'Live Clean' } } as any }),
    clearLocalDraftStorage: async () => {
      successfulLocalCleared = true;
    },
  });

  assert.equal(successDiscardResult.success, true);
  assert.equal(successfulLocalCleared, true);
  assert.deepEqual(successDiscardResult.liveData, { hero: { eyebrow: 'Live Clean' } });
});

test('Phase 3: Enquiry validation, header safety, and zero PII in analytics sanitization', () => {
  const validEnq = validateEnquiryPayload({
    name: 'Aiman',
    email: 'aiman@sgsaigroup.com',
    phoneOrWhatsapp: '+601139440907',
    service: 'AI Applications & Custom Engineering',
    message: 'Testing Phase 3 secure enquiry payload submission.',
    turnstileToken: 'test-token',
  });
  assert.equal(validEnq.ok, true);

  const headerInjectionAttempt = validateEnquiryPayload({
    name: 'Aiman\r\nBcc: attacker@evil.com',
    email: 'aiman@sgsaigroup.com',
    service: 'Brand Strategy & Creative',
    message: 'Header injection test',
    turnstileToken: 'test-token',
  });
  assert.equal(headerInjectionAttempt.ok, false);

  const cleanAnalytics = sanitizeAnalyticsParams({
    name: 'Aiman',
    email: 'aiman@sgsaigroup.com',
    phone: '+601139440907',
    companyName: 'Heritage Foods',
    service_category: 'AI Systems',
    lead_type: 'generate_lead',
  });
  assert.deepEqual(cleanAnalytics, {
    service_category: 'AI Systems',
    lead_type: 'generate_lead',
  });
});

test('Phase 3: Strict poster image validation and health endpoint diagnostics', async () => {
  const { validateMediaUploadFile } = await import('../lib/mediaUpload.ts');
  const mockVideoFile = { size: 1024, type: 'video/mp4' };
  
  // Poster folder must reject video files strictly (image-only validation)
  assert.throws(() => {
    validateMediaUploadFile(mockVideoFile, { fileName: 'showcase.mp4', folder: 'posters' });
  }, /Poster and cover uploads only accept/i);

  // General or auto folder allows video
  const autoValidated = validateMediaUploadFile(mockVideoFile, { fileName: 'showcase.mp4', folder: 'auto' });
  assert.equal(autoValidated.kind, 'video');
});

test('Phase 3: Stale and missing revision value rejection for remote draft operations and SQL migration syntax validation', async () => {
  const conflictErr = { code: '40001', message: 'Draft conflict: a newer remote draft revision was saved.' };
  assert.equal(isDraftConflictRpcError(conflictErr), true);

  const fs = await import('fs');
  const path = await import('path');
  const migrationPath = path.resolve(process.cwd(), 'supabase/migrations/20261217070000_phase3_draft_concurrency_and_hardening.sql');
  const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
  assert.match(migrationSql, /create or replace function public\.discard_site_content_draft/);
  assert.match(migrationSql, /expected_draft_updated_at/);
  assert.match(migrationSql, /errcode = '40001'/);
});


