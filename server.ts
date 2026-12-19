import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { generateSiteContentTs } from './src/data/contentSerializer.ts';
import {
  MAX_IMAGE_UPLOAD_BYTES as SHARED_MAX_IMAGE_UPLOAD_BYTES,
  MAX_VIDEO_UPLOAD_MB as SHARED_MAX_VIDEO_UPLOAD_MB,
  matchesMediaSignatureBytes,
} from './src/lib/mediaUpload.ts';
import {
  applyAdminNoIndexMeta,
  hydrateCrawlerSiteData,
  injectPrerenderedPrivacyHtml,
  injectPrerenderedRootHtml,
  renderLlmsMarkdown,
  renderSitemapXml,
} from './src/utils/crawlerRenderer.ts';
import {
  computeSubmissionHash,
  computeSubmissionWindow,
  isLocalDevHostname,
  isUuid,
  validateEnquiryPayload,
} from './src/utils/enquiryValidation.ts';
import {
  classifyNotificationRetryEligibility,
  dispatchEnquiryEmailAndPersistOutcome,
  executeAtomicEnquiryRetry,
  verifySupabaseCmsAdminSession,
  type ServiceEnquiryRecord,
} from './src/lib/enquiryRetryService.ts';
import {
  SITE_CONFIG,
  NAV_LINKS,
  HERO_CONTENT,
  WHO_WE_ARE_CONTENT,
  INDUSTRIES_CONTENT,
  EXPERTISE_CONTENT,
  WORK_CATEGORIES,
  CASE_STUDIES,
  CONTACT_CONTENT,
  SEO_SETTINGS,
  SOCIAL_PROFILES,
  ANALYTICS_CONFIG,
} from './src/data/siteContent.ts';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
const isProd = process.env.NODE_ENV === 'production';
const ENV_CMS_PASSCODE = (process.env.CMS_PASSCODE || '').trim();
const SESSION_SECRET =
  (process.env.CMS_SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const LOCAL_SETUP_TOKEN = (process.env.CMS_LOCAL_SETUP_TOKEN || '').trim();
const MAX_IMAGE_UPLOAD_BYTES = SHARED_MAX_IMAGE_UPLOAD_BYTES; // 15 MB limit for images
const CONFIGURED_MAX_VIDEO_MB = parseInt(
  process.env.CMS_MAX_VIDEO_UPLOAD_MB || String(SHARED_MAX_VIDEO_UPLOAD_MB),
  10
);
const MAX_VIDEO_UPLOAD_BYTES =
  (Number.isFinite(CONFIGURED_MAX_VIDEO_MB) && CONFIGURED_MAX_VIDEO_MB > 0
    ? CONFIGURED_MAX_VIDEO_MB
    : SHARED_MAX_VIDEO_UPLOAD_MB) *
  1024 *
  1024;
const ALLOWED_IMAGE_UPLOAD_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);
const ALLOWED_VIDEO_UPLOAD_EXTS = new Set([
  '.mp4',
  '.m4v',
  '.mov',
  '.webm',
  '.ogv',
  '.ogg',
  '.mkv',
  '.avi',
  '.3gp',
  '.mpeg',
  '.mpg',
]);
const ALLOWED_UPLOAD_EXTS = new Set([
  ...ALLOWED_IMAGE_UPLOAD_EXTS,
  ...ALLOWED_VIDEO_UPLOAD_EXTS,
]);
const ALLOWED_IMAGE_UPLOAD_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);
const ALLOWED_VIDEO_UPLOAD_MIMES = new Set([
  'video/mp4',
  'video/x-m4v',
  'video/m4v',
  'video/webm',
  'video/quicktime',
  'video/ogg',
  'application/ogg',
  'video/x-matroska',
  'video/matroska',
  'video/x-msvideo',
  'video/avi',
  'video/msvideo',
  'video/3gpp',
  'video/mpeg',
  'video/x-mpeg',
]);

// Ensure required directories exist
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'site-content.json');
const DRAFT_DATA_FILE = path.join(DATA_DIR, 'site-content-draft.json');
const MEDIA_LIBRARY_FILE = path.join(DATA_DIR, 'media-library.json');
const ADMIN_CREDENTIAL_FILE = path.join(DATA_DIR, 'cms-admin.json');
const DEV_ENQUIRIES_FILE = path.join(DATA_DIR, 'dev-enquiries.json');
const UPLOADS_DIR = path.resolve(process.cwd(), 'public/assets/uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// In-memory versioning & SSE subscribers
let contentVersion = Date.now().toString();
const sseClients = new Set<Response>();

interface StoredAdminCredential {
  salt: string;
  hash: string;
  updatedAt: string;
}

function readStoredAdminCredential(): StoredAdminCredential | null {
  try {
    if (!fs.existsSync(ADMIN_CREDENTIAL_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(ADMIN_CREDENTIAL_FILE, 'utf-8'));
    if (typeof raw?.salt === 'string' && typeof raw?.hash === 'string') {
      return raw as StoredAdminCredential;
    }
  } catch {
    // ignore malformed credential file
  }
  return null;
}

function getServerAuthMode(): 'env' | 'claimed' | 'setup_required' {
  if (ENV_CMS_PASSCODE.length > 0) return 'env';
  if (readStoredAdminCredential()) return 'claimed';
  return 'setup_required';
}

function hashPasscodeScrypt(passcode: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyPasscodeInput(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;

  if (ENV_CMS_PASSCODE.length > 0) {
    const a = crypto.createHash('sha256').update(trimmed).digest();
    const b = crypto.createHash('sha256').update(ENV_CMS_PASSCODE).digest();
    return crypto.timingSafeEqual(a, b);
  }

  const stored = readStoredAdminCredential();
  if (!stored) return false;

  const derived = crypto.scryptSync(trimmed, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function issueSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp: Date.now() + SESSION_TTL_MS }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    return parsed?.role === 'admin' && typeof parsed?.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function isAuthorizedCmsRequest(req: Request): boolean {
  const authHeader =
    typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
  if (authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (verifySessionToken(bearerToken)) return true;
  }

  const headerToken =
    typeof req.headers['x-cms-auth'] === 'string' ? req.headers['x-cms-auth'].trim() : '';
  if (headerToken && (verifySessionToken(headerToken) || verifyPasscodeInput(headerToken))) {
    return true;
  }

  return false;
}

function requireCmsAuth(req: Request, res: Response, next: NextFunction): void {
  if (!isAuthorizedCmsRequest(req)) {
    res.status(401).json({
      success: false,
      error: 'Unauthorized: Valid CMS admin session required.',
    });
    return;
  }
  next();
}

function broadcastUpdate(data: unknown, version: string) {
  const payload = `data: ${JSON.stringify({ type: 'content_update', version, timestamp: Date.now(), data })}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function atomicWriteFileSync(targetPath: string, content: string | Buffer): void {
  const tempPath = `${targetPath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tempPath, content);
  fs.renameSync(tempPath, targetPath);
}

// Default baseline data in case file is absent
const DEFAULT_SITE_DATA = {
  config: SITE_CONFIG,
  navLinks: NAV_LINKS,
  hero: HERO_CONTENT,
  whoWeAre: WHO_WE_ARE_CONTENT,
  industries: INDUSTRIES_CONTENT,
  expertise: EXPERTISE_CONTENT,
  workCategories: WORK_CATEGORIES,
  caseStudies: CASE_STUDIES,
  contact: CONTACT_CONTENT,
  seo: SEO_SETTINGS,
  social: SOCIAL_PROFILES,
  analytics: ANALYTICS_CONFIG,
};

// Seed or load site-content.json
function loadContentFromDisk() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      if (raw && raw.trim().startsWith('{')) {
        return JSON.parse(raw);
      }
    }
  } catch (err) {
    console.warn('Error reading data/site-content.json, resetting to defaults:', err);
  }
  atomicWriteFileSync(DATA_FILE, JSON.stringify(DEFAULT_SITE_DATA, null, 2));
  return DEFAULT_SITE_DATA;
}

function computeJsonMd5(value: unknown): string {
  return crypto.createHash('md5').update(JSON.stringify(value ?? null)).digest('hex');
}

function loadDraftFromDisk(): { exists: boolean; data: any; updatedAt?: string; draftHash?: string } {
  try {
    if (fs.existsSync(DRAFT_DATA_FILE)) {
      const raw = fs.readFileSync(DRAFT_DATA_FILE, 'utf-8');
      if (raw && raw.trim().startsWith('{')) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.data && parsed.data.hero) {
          return {
            exists: true,
            data: parsed.data,
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
            draftHash: computeJsonMd5(parsed.data),
          };
        }
      }
    }
  } catch (err) {
    console.warn('Error reading data/site-content-draft.json:', err);
  }
  return { exists: false, data: null };
}

function saveDraftToDisk(data: any): { updatedAt: string; draftHash: string } {
  const updatedAt = new Date().toISOString();
  const draftHash = computeJsonMd5(data);
  atomicWriteFileSync(DRAFT_DATA_FILE, JSON.stringify({ updatedAt, draftHash, data }, null, 2));
  return { updatedAt, draftHash };
}

function clearDraftOnDisk(): void {
  try {
    if (fs.existsSync(DRAFT_DATA_FILE)) {
      fs.unlinkSync(DRAFT_DATA_FILE);
    }
  } catch (err) {
    console.warn('Warning removing draft file:', err);
  }
}

interface LocalMediaLibraryRecord {
  id: string;
  storagePath: string;
  publicUrl: string;
  fileName: string;
  displayName: string;
  mediaKind: 'image' | 'video';
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  aspectRatio: string | null;
  durationSeconds: number | null;
  sha256Hash: string | null;
  isCoverAsset: boolean;
  uploadedBy: string | null;
  createdAt: string;
  updatedAt: string;
  trashedAt: string | null;
  trashedBy: string | null;
}

function readLocalMediaLibrary(): LocalMediaLibraryRecord[] {
  let stored: LocalMediaLibraryRecord[] = [];
  try {
    if (fs.existsSync(MEDIA_LIBRARY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(MEDIA_LIBRARY_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        stored = parsed;
      }
    }
  } catch {
    stored = [];
  }

  const byPath = new Map<string, LocalMediaLibraryRecord>();
  for (const row of stored) {
    if (row?.storagePath) {
      byPath.set(row.storagePath, row);
    }
  }

  // Merge any files present inside public/assets/uploads
  try {
    const entries = fs.readdirSync(UPLOADS_DIR);
    for (const fileName of entries) {
      if (fileName.startsWith('.tmp-')) continue;
      const fullPath = path.resolve(UPLOADS_DIR, fileName);
      if (!fullPath.startsWith(UPLOADS_DIR + path.sep)) continue;
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      const publicUrl = `/assets/uploads/${fileName}`;
      if (!byPath.has(publicUrl)) {
        const ext = path.extname(fileName).toLowerCase();
        const isVid = ALLOWED_VIDEO_UPLOAD_EXTS.has(ext);
        const nowIso = stat.birthtime?.toISOString() || new Date().toISOString();
        byPath.set(publicUrl, {
          id: `local-${fileName}`,
          storagePath: publicUrl,
          publicUrl,
          fileName,
          displayName: fileName,
          mediaKind: isVid ? 'video' : 'image',
          mimeType: isVid ? 'video/mp4' : 'image/webp',
          sizeBytes: stat.size,
          width: null,
          height: null,
          aspectRatio: null,
          durationSeconds: null,
          sha256Hash: null,
          isCoverAsset: false,
          uploadedBy: 'local-admin',
          createdAt: nowIso,
          updatedAt: stat.mtime?.toISOString() || nowIso,
          trashedAt: null,
          trashedBy: null,
        });
      }
    }
  } catch {
    // ignore uploads scan error
  }

  return Array.from(byPath.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
}

function writeLocalMediaLibrary(records: LocalMediaLibraryRecord[]): void {
  atomicWriteFileSync(MEDIA_LIBRARY_FILE, JSON.stringify(records, null, 2));
}

// Save content atomically to disk
function saveContentToDisk(data: any) {
  atomicWriteFileSync(DATA_FILE, JSON.stringify(data, null, 2));

  // Sync atomically to src/data/siteContent.ts and public/sitemap.xml for repository parity
  try {
    const tsCode = generateSiteContentTs(data);
    const tsPath = path.resolve(process.cwd(), 'src/data/siteContent.ts');
    atomicWriteFileSync(tsPath, tsCode);
  } catch (err) {
    console.warn('Warning syncing to src/data/siteContent.ts:', err);
  }

  try {
    const publicSitemapPath = path.resolve(process.cwd(), 'public/sitemap.xml');
    atomicWriteFileSync(publicSitemapPath, renderSitemapXml(new Date().toISOString()));
  } catch (err) {
    console.warn('Warning updating public/sitemap.xml:', err);
  }

  contentVersion = Date.now().toString();
  broadcastUpdate(data, contentVersion);
  return contentVersion;
}

// Parse JSON bodies (up to 50MB for canvas snapshots and embedded data)
app.use(express.json({ limit: '50mb' }));

// Gracefully handle malformed JSON syntax errors in incoming request bodies
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  if (err instanceof SyntaxError && 'status' in err && (err as any).status === 400 && 'body' in err) {
    res.status(400).json({
      success: false,
      error: 'Malformed JSON payload: please check body formatting.',
    });
    return;
  }
  next(err);
});

function normalizePublicSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      /^[a-z0-9-]+\.supabase\.(co|in|net)$/i.test(parsed.hostname)
    ) {
      return parsed.origin;
    }
    if (parsed.protocol === 'https:' && parsed.hostname === 'supabase.com') {
      const match = parsed.pathname.match(/^\/dashboard\/project\/([a-z0-9-]+)/i);
      if (match?.[1]) {
        return `https://${match[1]}.supabase.co`;
      }
    }
  } catch {
    // ignore
  }
  return trimmed;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json({
    status: 'healthy',
    version: '1.3.0',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  });
});

// 0. Public Client Config (only scoped browser-safe Supabase URL/Anon Key, never secrets)
app.get('/api/public-config', (_req: Request, res: Response) => {
  const supabaseUrl = normalizePublicSupabaseUrl(
    process.env.VITE_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      ''
  );
  const supabaseAnonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();

  const turnstileSiteKey = (
    process.env.VITE_TURNSTILE_SITE_KEY ||
    process.env.TURNSTILE_SITE_KEY ||
    ''
  ).trim();

  const rawGaId = (
    process.env.VITE_GA_MEASUREMENT_ID ||
    process.env.GA_MEASUREMENT_ID ||
    ''
  ).trim();
  const gaMeasurementId = /^G-[A-Z0-9]{6,14}$/i.test(rawGaId) ? rawGaId : '';

  const rawGtmId = (
    process.env.VITE_GTM_CONTAINER_ID ||
    process.env.GTM_CONTAINER_ID ||
    ''
  ).trim();
  const gtmContainerId = /^GTM-[A-Z0-9]{5,12}$/i.test(rawGtmId) ? rawGtmId : '';

  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json({
    success: true,
    supabaseUrl,
    supabaseAnonKey,
    turnstileSiteKey,
    gaMeasurementId,
    gtmContainerId,
    serverAuthMode: getServerAuthMode(),
  });
});

// 0a. Public Enquiry Persistence & Verified Notification Endpoints (/api/enquiry, /api/enquiry-retry)
const enquiryIpWindows = new Map<string, number[]>();
const enquiryDedupeHashes = new Map<string, number>();
const usedTurnstileTokens = new Map<string, number>();

type ServerEnquiryRow = ServiceEnquiryRecord;

const VALID_DEV_ENQUIRY_STATUSES = new Set(['new', 'contacted', 'qualified', 'archived']);

interface LocalDevEnquiryFixture {
  id: string;
  created_at: string;
  name: string;
  email: string;
  phone_or_whatsapp: string | null;
  engagement_pathway: string | null;
  service_category: string;
  message: string;
  source_page: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  status: 'new' | 'contacted' | 'qualified' | 'archived';
  notification_status: 'pending' | 'sent' | 'failed' | 'skipped';
  notification_attempts: number;
  notification_last_attempt_at: string | null;
  notification_sent_at: string | null;
  notification_message_id: string | null;
  notification_error: string | null;
}

function buildSeedDevEnquiries(): LocalDevEnquiryFixture[] {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  return [
    {
      id: '00000000-0000-4000-8000-000000000101',
      created_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      name: 'Haris Iskandar (Sample Dev)',
      email: 'haris.sample@example.my',
      phone_or_whatsapp: '+60123456789',
      engagement_pathway: 'Brand & AI Growth Sprint',
      service_category: 'AI Business Applications & Workflows',
      message: 'Local development sample enquiry: interested in automating quotation intake and WhatsApp customer follow-up for our regional distributor team.',
      source_page: '/services/ai-business-applications-malaysia',
      utm_source: 'linkedin',
      utm_medium: 'paid-social',
      utm_campaign: 'sme-ai-q4',
      status: 'new',
      notification_status: 'sent',
      notification_attempts: 1,
      notification_last_attempt_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      notification_sent_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      notification_message_id: 'dev_msg_101',
      notification_error: null,
    },
    {
      id: '00000000-0000-4000-8000-000000000102',
      created_at: new Date(now - 1 * day - 4 * 60 * 60 * 1000).toISOString(),
      name: 'Mei Ling Tan (Sample Dev)',
      email: 'meiling.sample@example.my',
      phone_or_whatsapp: '01122334455',
      engagement_pathway: 'Full Brand Strategy & Repositioning',
      service_category: 'Brand Strategy & Positioning',
      message: 'Local development sample enquiry: looking to reposition our B2B industrial brand ahead of regional expansion across Malaysia and Singapore.',
      source_page: '/services/brand-strategy-malaysia',
      utm_source: 'google',
      utm_medium: 'cpc',
      utm_campaign: 'brand-strategy-my',
      status: 'contacted',
      notification_status: 'failed',
      notification_attempts: 1,
      notification_last_attempt_at: new Date(now - 1 * day - 4 * 60 * 60 * 1000).toISOString(),
      notification_sent_at: null,
      notification_message_id: null,
      notification_error: 'Simulated dev transport timeout',
    },
    {
      id: '00000000-0000-4000-8000-000000000103',
      created_at: new Date(now - 3 * day).toISOString(),
      name: 'Prakash Nair (Sample Dev)',
      email: 'prakash.sample@example.my',
      phone_or_whatsapp: '+60198887766',
      engagement_pathway: 'Digital Campaign & Film Production',
      service_category: 'AI Commercial Film & Showreel Production',
      message: 'Local development sample enquiry: seeking a high-impact launch film and digital campaign asset suite for an engineering flagship milestone.',
      source_page: '/industries/sewerage-engineering',
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      status: 'qualified',
      notification_status: 'sent',
      notification_attempts: 1,
      notification_last_attempt_at: new Date(now - 3 * day).toISOString(),
      notification_sent_at: new Date(now - 3 * day).toISOString(),
      notification_message_id: 'dev_msg_103',
      notification_error: null,
    },
    {
      id: '00000000-0000-4000-8000-000000000104',
      created_at: new Date(now - 6 * day).toISOString(),
      name: 'Nadia Rahman (Sample Dev)',
      email: 'nadia.sample@example.my',
      phone_or_whatsapp: null,
      engagement_pathway: 'Advisory Retainer',
      service_category: 'Practical AI Systems Consulting',
      message: 'Local development sample enquiry: exploring internal AI knowledge retrieval and compliance workflow review with privacy-first guardrails.',
      source_page: null,
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      status: 'new',
      notification_status: 'skipped',
      notification_attempts: 0,
      notification_last_attempt_at: null,
      notification_sent_at: null,
      notification_message_id: null,
      notification_error: null,
    },
    {
      id: '00000000-0000-4000-8000-000000000105',
      created_at: new Date(now - 7 * day).toISOString(),
      name: 'Farid Zulkifli (Sample Dev)',
      email: 'farid.sample@example.my',
      phone_or_whatsapp: '+60175554433',
      engagement_pathway: 'Strategic Brand & Web Architecture',
      service_category: 'Web & Commerce Platforms',
      message: 'Local development sample enquiry: definitive Resend 422 validation failure fixture safe for manual retry.',
      source_page: '/services/brand-strategy-malaysia',
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      status: 'new',
      notification_status: 'failed',
      notification_attempts: 1,
      notification_last_attempt_at: new Date(now - 7 * day).toISOString(),
      notification_sent_at: null,
      notification_message_id: null,
      notification_error: 'Resend HTTP 422: validation_error sender configuration check',
    },
  ];
}

function readDevEnquiries(): LocalDevEnquiryFixture[] {
  if (isProd) return [];
  try {
    if (fs.existsSync(DEV_ENQUIRIES_FILE)) {
      const raw = fs.readFileSync(DEV_ENQUIRIES_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as LocalDevEnquiryFixture[];
      }
    }
  } catch {
    // fall back to fresh seed
  }
  const seeded = buildSeedDevEnquiries();
  atomicWriteFileSync(DEV_ENQUIRIES_FILE, JSON.stringify(seeded, null, 2));
  return seeded;
}

function writeDevEnquiries(rows: LocalDevEnquiryFixture[]): void {
  if (isProd) return;
  atomicWriteFileSync(DEV_ENQUIRIES_FILE, JSON.stringify(rows, null, 2));
}

// Notification dispatch, idempotency, timeout handling, and strict is_cms_admin() RPC verification live in src/lib/enquiryRetryService.ts

app.post('/api/enquiry', async (req: Request, res: Response) => {
  const validation = validateEnquiryPayload(req.body);
  if (!validation.ok) {
    res.status(400).json({
      success: false,
      persisted: false,
      code: validation.code,
      error: validation.error,
      fieldErrors: validation.fieldErrors,
    });
    return;
  }

  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const requestHost = (req.hostname || '').trim().toLowerCase();
  const isLocalDev = isLocalDevHostname(requestHost);
  const turnstileSecret = (process.env.TURNSTILE_SECRET_KEY || '').trim();

  if (!isLocalDev && !turnstileSecret) {
    res.status(503).json({
      success: false,
      persisted: false,
      code: 'SECURITY_UNCONFIGURED',
      error:
        'Security verification is not configured on this environment yet. Send your prepared brief immediately via WhatsApp or direct email below.',
    });
    return;
  }

  const recentHits = (enquiryIpWindows.get(clientIp) || []).filter((ts) => now - ts < windowMs);
  if (recentHits.length >= 5) {
    res.status(429).json({
      success: false,
      persisted: false,
      resetChallenge: true,
      code: 'RATE_LIMITED',
      error: 'Too many submissions received. Please wait a few minutes or contact us directly via WhatsApp.',
    });
    return;
  }

  // Record this attempt against the IP window so failed challenge retries are also throttled
  recentHits.push(now);
  enquiryIpWindows.set(clientIp, recentHits);

  if (turnstileSecret) {
    if (!validation.turnstileToken) {
      res.status(400).json({
        success: false,
        persisted: false,
        resetChallenge: true,
        code: 'CHALLENGE_REQUIRED',
        error: 'Please complete the security verification check before submitting.',
      });
      return;
    }

    const tokenDigest = crypto
      .createHash('sha256')
      .update(`ts:${validation.turnstileToken}`)
      .digest('hex');
    for (const [k, exp] of usedTurnstileTokens.entries()) {
      if (now - exp > 5 * 60 * 1000) usedTurnstileTokens.delete(k);
    }
    if (usedTurnstileTokens.has(tokenDigest)) {
      res.status(400).json({
        success: false,
        persisted: false,
        resetChallenge: true,
        code: 'CHALLENGE_REUSED',
        error: 'Verification token was already used. Please complete the check again.',
      });
      return;
    }

    try {
      const verifyBody = new URLSearchParams({
        secret: turnstileSecret,
        response: validation.turnstileToken,
        remoteip: clientIp,
        idempotency_key: crypto.randomUUID(),
      });
      const tsRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: verifyBody.toString(),
      });
      const tsJson = (await tsRes.json()) as {
        success?: boolean;
        hostname?: string;
        challenge_ts?: string;
        'error-codes'?: string[];
      };

      if (!tsRes.ok || !tsJson.success) {
        const errCodes = Array.isArray(tsJson['error-codes']) ? tsJson['error-codes'] : [];
        const isTimeoutOrDup = errCodes.includes('timeout-or-duplicate');
        res.status(400).json({
          success: false,
          persisted: false,
          resetChallenge: true,
          code: isTimeoutOrDup ? 'CHALLENGE_EXPIRED' : 'CHALLENGE_FAILED',
          error: isTimeoutOrDup
            ? 'Security verification expired or was already used. Please complete the check again.'
            : 'Security verification failed. Please complete the check again.',
        });
        return;
      }

      const verifiedHost = (tsJson.hostname || '').trim().toLowerCase();
      if (!verifiedHost || (requestHost && verifiedHost !== requestHost)) {
        res.status(400).json({
          success: false,
          persisted: false,
          resetChallenge: true,
          code: 'CHALLENGE_HOSTNAME_MISMATCH',
          error: 'Security verification hostname mismatch. Please refresh and retry.',
        });
        return;
      }

      if (tsJson.challenge_ts) {
        const challengeMs = Date.parse(tsJson.challenge_ts);
        if (!Number.isNaN(challengeMs) && now - challengeMs > 5 * 60 * 1000) {
          res.status(400).json({
            success: false,
            persisted: false,
            resetChallenge: true,
            code: 'CHALLENGE_EXPIRED',
            error: 'Security check expired. Please complete the check again.',
          });
          return;
        }
      }

      usedTurnstileTokens.set(tokenDigest, now);
    } catch {
      res.status(503).json({
        success: false,
        persisted: false,
        resetChallenge: true,
        code: 'CHALLENGE_ERROR',
        error: 'Unable to verify security check right now. Please try again or use WhatsApp/email below.',
      });
      return;
    }
  }

  const submissionHash = await computeSubmissionHash(validation.record);
  const submissionWindow = computeSubmissionWindow(now);
  const dedupeKey = `${submissionHash}:${submissionWindow}`;
  const existingDupAt = enquiryDedupeHashes.get(dedupeKey);
  if (existingDupAt && now - existingDupAt < windowMs) {
    res.status(409).json({
      success: false,
      persisted: false,
      resetChallenge: true,
      code: 'DUPLICATE_ENQUIRY',
      error: 'This exact enquiry was already submitted recently.',
    });
    return;
  }

  const supabaseOrigin = normalizePublicSupabaseUrl(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
  );
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!supabaseOrigin || !serviceRoleKey) {
    res.status(503).json({
      success: false,
      persisted: false,
      resetChallenge: true,
      code: 'PERSISTENCE_UNCONFIGURED',
      error:
        'Online enquiry storage is not configured in this environment. Send your prepared brief via WhatsApp or direct email below.',
    });
    return;
  }

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const notifyEmail = (process.env.ENQUIRY_NOTIFY_EMAIL || '').trim();
  const initialNotificationStatus = resendKey && notifyEmail ? 'pending' : 'skipped';

  try {
    const tenMinutesAgoIso = new Date(now - 10 * 60 * 1000).toISOString();
    const rollingCheckRes = await fetch(
      `${supabaseOrigin}/rest/v1/contact_enquiries?submission_hash=eq.${encodeURIComponent(submissionHash)}&created_at=gte.${encodeURIComponent(tenMinutesAgoIso)}&select=id&limit=1`,
      {
        method: 'GET',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Accept: 'application/json',
        },
      }
    );
    if (rollingCheckRes.ok) {
      const existingRows = (await rollingCheckRes.json().catch(() => [])) as Array<{ id?: string }>;
      if (Array.isArray(existingRows) && existingRows.length > 0) {
        res.status(409).json({
          success: false,
          persisted: false,
          resetChallenge: true,
          code: 'DUPLICATE_ENQUIRY',
          error: 'This exact enquiry was already submitted recently.',
        });
        return;
      }
    }

    const insertRes = await fetch(`${supabaseOrigin}/rest/v1/contact_enquiries`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        ...validation.record,
        submission_hash: submissionHash,
        submission_window: submissionWindow,
        notification_status: initialNotificationStatus,
        notification_attempts: 0,
      }),
    });

    if (!insertRes.ok) {
      const errText = await insertRes.text();
      if (insertRes.status === 404 || errText.includes('PGRST205') || errText.includes('42P01')) {
        res.status(503).json({
          success: false,
          persisted: false,
          resetChallenge: true,
          code: 'MIGRATION_REQUIRED',
          error:
            'The enquiry database table migration has not been applied yet. Send your prepared brief via WhatsApp or direct email below.',
        });
        return;
      }
      if (insertRes.status === 409 || errText.includes('23505')) {
        res.status(409).json({
          success: false,
          persisted: false,
          resetChallenge: true,
          code: 'DUPLICATE_ENQUIRY',
          error: 'This exact enquiry was already submitted recently.',
        });
        return;
      }
      res.status(502).json({
        success: false,
        persisted: false,
        resetChallenge: true,
        code: 'UPSTREAM_ERROR',
        error: 'Unable to store your enquiry right now. Send it directly via WhatsApp or email below.',
      });
      return;
    }

    const rows = (await insertRes.json()) as ServerEnquiryRow[];
    const insertedRow = Array.isArray(rows) ? rows[0] : null;
    const insertedId = insertedRow?.id || null;
    enquiryDedupeHashes.set(dedupeKey, now);

    if (insertedRow && resendKey && notifyEmail) {
      void dispatchEnquiryEmailAndPersistOutcome({
        enquiry: insertedRow,
        resendKey,
        notifyEmail,
        supabaseOrigin,
        serviceRoleKey,
        expectedStatus: 'pending',
        expectedAttempts: 0,
        nextAttempts: 1,
      });
    }

    res.status(201).json({
      success: true,
      persisted: true,
      enquiryId: insertedId,
      notificationStatus: initialNotificationStatus,
    });
  } catch {
    res.status(502).json({
      success: false,
      persisted: false,
      resetChallenge: true,
      code: 'UPSTREAM_ERROR',
      error: 'Unable to store your enquiry right now. Send it directly via WhatsApp or email below.',
    });
  }
});

app.post('/api/enquiry-retry', async (req: Request, res: Response) => {
  const supabaseOrigin = normalizePublicSupabaseUrl(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
  );
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!supabaseOrigin || !serviceRoleKey || !anonKey) {
    res.status(503).json({ success: false, error: 'Server Supabase configuration missing.' });
    return;
  }

  const adminAuth = await verifySupabaseCmsAdminSession({
    authorizationHeader:
      typeof req.headers.authorization === 'string' ? req.headers.authorization : null,
    supabaseOrigin,
    anonKey,
  });
  if (!adminAuth.ok) {
    res.status(adminAuth.httpStatus).json({
      success: false,
      error: adminAuth.reason || 'Unauthorized: CMS admin token required.',
    });
    return;
  }

  if (!isUuid(req.body?.enquiryId)) {
    res.status(400).json({ success: false, error: 'Valid enquiryId UUID required.' });
    return;
  }

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const notifyEmail = (process.env.ENQUIRY_NOTIFY_EMAIL || '').trim();
  if (!resendKey || !notifyEmail) {
    res.status(503).json({
      success: false,
      error: 'RESEND_API_KEY or ENQUIRY_NOTIFY_EMAIL is not configured.',
    });
    return;
  }

  try {
    const outcome = await executeAtomicEnquiryRetry({
      enquiryId: req.body.enquiryId,
      supabaseOrigin,
      serviceRoleKey,
      resendKey,
      notifyEmail,
    });
    res.status(outcome.httpStatus).json({
      success: outcome.ok,
      alreadySent: outcome.alreadySent,
      code: outcome.code,
      reconciliationRequired: outcome.reconciliationRequired,
      sentByProvider: outcome.sentByProvider,
      notification_status: outcome.status,
      notification_message_id: outcome.messageId || null,
      error: outcome.error || null,
    });
  } catch {
    res.status(502).json({ success: false, error: 'Unable to retry email notification.' });
  }
});

// Isolated local development enquiries workspace endpoints (disabled in production)
app.get('/api/admin/dev-enquiries', requireCmsAuth, (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Development enquiry endpoints are disabled in production.',
    });
    return;
  }
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json({
    success: true,
    items: readDevEnquiries(),
  });
});

app.patch('/api/admin/dev-enquiries/:id/status', requireCmsAuth, (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Development enquiry endpoints are disabled in production.',
    });
    return;
  }
  const { id } = req.params;
  const nextStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
  if (!isUuid(id) || !VALID_DEV_ENQUIRY_STATUSES.has(nextStatus)) {
    res.status(400).json({ success: false, error: 'Valid enquiry UUID and pipeline status required.' });
    return;
  }
  const rows = readDevEnquiries();
  const idx = rows.findIndex((row) => row.id === id);
  if (idx === -1) {
    res.status(404).json({ success: false, error: 'Development enquiry not found.' });
    return;
  }
  rows[idx] = {
    ...rows[idx],
    status: nextStatus as LocalDevEnquiryFixture['status'],
  };
  writeDevEnquiries(rows);
  res.json({ success: true, item: rows[idx] });
});

app.post('/api/admin/dev-enquiries/:id/retry-dev', requireCmsAuth, (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Development enquiry endpoints are disabled in production.',
    });
    return;
  }
  const { id } = req.params;
  if (!isUuid(id)) {
    res.status(400).json({ success: false, error: 'Valid enquiry UUID required.' });
    return;
  }
  const rows = readDevEnquiries();
  const idx = rows.findIndex((row) => row.id === id);
  if (idx === -1) {
    res.status(404).json({ success: false, error: 'Development enquiry not found.' });
    return;
  }
  const existing = rows[idx];
  const eligibility = classifyNotificationRetryEligibility(existing);
  if (eligibility.reasonKind === 'already_sent') {
    res.status(200).json({ success: true, alreadySent: true, item: existing });
    return;
  }
  if (!eligibility.retryable) {
    res.status(409).json({
      success: false,
      reconciliationRequired: eligibility.reconciliationRequired,
      code: eligibility.reconciliationRequired ? 'RECONCILIATION_REQUIRED' : 'RETRY_IN_PROGRESS',
      error:
        eligibility.reason ||
        'Only definitively failed or skipped development notifications may be retried.',
    });
    return;
  }
  const nowIso = new Date().toISOString();
  const attempts = (existing.notification_attempts || 0) + 1;
  rows[idx] = {
    ...existing,
    notification_status: 'sent',
    notification_attempts: attempts,
    notification_last_attempt_at: nowIso,
    notification_sent_at: nowIso,
    notification_message_id: `dev_retry_${attempts}_${id.slice(-4)}`,
    notification_error: null,
  };
  writeDevEnquiries(rows);
  res.json({ success: true, item: rows[idx] });
});

// 0b. Local Express Admin Auth Endpoints (used when Supabase is not configured)
app.get('/api/auth/status', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json({
    success: true,
    mode: getServerAuthMode(),
    authenticated: isAuthorizedCmsRequest(req),
  });
});

app.post('/api/auth/setup', (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Local CMS passcode setup is disabled in production.',
    });
    return;
  }
  const remoteAddress = req.socket.remoteAddress || '';
  const isLoopback =
    remoteAddress === '127.0.0.1' ||
    remoteAddress === '::1' ||
    remoteAddress === '::ffff:127.0.0.1';
  const suppliedSetupToken =
    typeof req.headers['x-cms-setup-token'] === 'string'
      ? req.headers['x-cms-setup-token'].trim()
      : '';
  const hasValidSetupToken =
    LOCAL_SETUP_TOKEN.length >= 24 &&
    suppliedSetupToken.length === LOCAL_SETUP_TOKEN.length &&
    crypto.timingSafeEqual(
      Buffer.from(suppliedSetupToken, 'utf8'),
      Buffer.from(LOCAL_SETUP_TOKEN, 'utf8')
    );

  // Never allow an arbitrary remote visitor to claim an unconfigured CMS.
  // Local development may initialise directly; any remote recovery requires
  // an explicit high-entropy one-time token supplied by the operator.
  if (!isLoopback && !hasValidSetupToken) {
    res.status(403).json({
      success: false,
      error: 'Initial CMS setup is restricted to localhost or an authorised recovery token.',
    });
    return;
  }

  const currentMode = getServerAuthMode();
  if (currentMode !== 'setup_required') {
    res.status(409).json({
      success: false,
      mode: currentMode,
      error: 'Admin passcode is already configured. Please enter your passcode to sign in.',
    });
    return;
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (passcode.length < 6) {
    res.status(400).json({
      success: false,
      error: 'Please choose an admin passcode with at least 6 characters.',
    });
    return;
  }

  try {
    const { salt, hash } = hashPasscodeScrypt(passcode);
    atomicWriteFileSync(
      ADMIN_CREDENTIAL_FILE,
      JSON.stringify({ salt, hash, updatedAt: new Date().toISOString() }, null, 2)
    );
    const token = issueSessionToken();
    res.json({
      success: true,
      token,
      mode: 'claimed',
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: err?.message || 'Failed to store admin credentials.',
    });
  }
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const mode = getServerAuthMode();
  if (mode === 'setup_required') {
    res.status(400).json({
      success: false,
      mode,
      error: 'No admin passcode configured yet. Complete initial setup first.',
    });
    return;
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  if (!verifyPasscodeInput(passcode)) {
    res.status(401).json({
      success: false,
      error: 'Invalid administrator passcode.',
    });
    return;
  }

  const token = issueSessionToken();
  res.json({
    success: true,
    token,
    mode,
  });
});

// 1. SSE Real-Time Stream Endpoint
app.get('/api/content/stream', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.add(res);

  const initialContent = loadContentFromDisk();
  res.write(`data: ${JSON.stringify({ type: 'init', version: contentVersion, timestamp: Date.now(), data: initialContent })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

// 2. GET /api/content - Return live server content
app.get('/api/content', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  const content = loadContentFromDisk();
  let updatedAt: string | null = null;
  try {
    if (fs.existsSync(DATA_FILE)) {
      updatedAt = fs.statSync(DATA_FILE).mtime.toISOString();
    }
  } catch {
    updatedAt = null;
  }
  res.json({
    success: true,
    version: contentVersion,
    updatedAt,
    data: content,
  });
});

// 3. POST /api/content - Protected live CMS persistence (disabled in production)
app.post('/api/content', requireCmsAuth, (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Express filesystem content mutations are disabled in production.',
    });
    return;
  }

  const payload = req.body?.content || req.body?.data || req.body;
  if (!payload || typeof payload !== 'object' || !payload.hero || !Array.isArray(payload.caseStudies)) {
    res.status(400).json({
      success: false,
      error: 'Invalid payload: SiteData must contain hero and caseStudies array.',
    });
    return;
  }

  try {
    const updatedVersion = saveContentToDisk(payload);
    let updatedAt = new Date().toISOString();
    try {
      if (fs.existsSync(DATA_FILE)) {
        updatedAt = fs.statSync(DATA_FILE).mtime.toISOString();
      }
    } catch {
      // use fallback timestamp
    }
    res.json({
      success: true,
      message: 'Successfully saved to server 24/7 live storage.',
      version: updatedVersion,
      updatedAt,
      savedAt: updatedAt,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: err?.message || 'Failed to persist content to server.',
    });
  }
});

// 3b. Protected CMS Draft Endpoints (keeps live site clean until Publish Live; disabled in production)
app.get('/api/draft', requireCmsAuth, (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Express filesystem draft endpoints are disabled in production.',
    });
    return;
  }
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  const draft = loadDraftFromDisk();
  res.json({
    success: true,
    hasDraft: draft.exists,
    updatedAt: draft.updatedAt || null,
    draftHash: draft.draftHash || null,
    data: draft.data,
  });
});

app.post('/api/draft', requireCmsAuth, (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Express filesystem draft mutations are disabled in production.',
    });
    return;
  }

  const payload = req.body?.content || req.body?.data || req.body;
  if (!payload || typeof payload !== 'object' || !payload.hero || !Array.isArray(payload.caseStudies)) {
    res.status(400).json({
      success: false,
      error: 'Invalid draft payload: SiteData must contain hero and caseStudies array.',
    });
    return;
  }

  const expectedUpdatedAt =
    typeof req.body?.expectedUpdatedAt === 'string' && req.body.expectedUpdatedAt.trim()
      ? req.body.expectedUpdatedAt.trim()
      : null;
  const expectedDraftHash =
    typeof req.body?.expectedDraftHash === 'string' && req.body.expectedDraftHash.trim()
      ? req.body.expectedDraftHash.trim()
      : null;
  const forceOverwrite = Boolean(req.body?.forceOverwrite);

  const existingDraft = loadDraftFromDisk();
  if (!forceOverwrite) {
    if (existingDraft.exists) {
      if (!expectedDraftHash || expectedDraftHash !== existingDraft.draftHash) {
        res.status(409).json({
          success: false,
          conflict: true,
          code: 'DRAFT_CONFLICT',
          error: 'Draft conflict: remote local draft hash changed or is missing. Reload before saving.',
        });
        return;
      }
      if (
        existingDraft.updatedAt &&
        (!expectedUpdatedAt || expectedUpdatedAt !== existingDraft.updatedAt)
      ) {
        res.status(409).json({
          success: false,
          conflict: true,
          code: 'DRAFT_CONFLICT',
          error: 'Draft conflict: a newer local draft revision already exists.',
        });
        return;
      }
    } else if (expectedUpdatedAt || expectedDraftHash) {
      res.status(409).json({
        success: false,
        conflict: true,
        code: 'DRAFT_CONFLICT',
        error: 'Draft conflict: the existing remote draft was published or discarded elsewhere.',
      });
      return;
    }
  }

  try {
    const { updatedAt, draftHash } = saveDraftToDisk(payload);
    res.json({
      success: true,
      message: 'Draft saved safely (live website unchanged until published).',
      updatedAt,
      draftHash,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: err?.message || 'Failed to persist draft to server.',
    });
  }
});

app.delete('/api/draft', requireCmsAuth, (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Express filesystem draft mutations are disabled in production.',
    });
    return;
  }

  const expectedUpdatedAt =
    typeof req.body?.expectedUpdatedAt === 'string' && req.body.expectedUpdatedAt.trim()
      ? req.body.expectedUpdatedAt.trim()
      : null;
  const expectedDraftHash =
    typeof req.body?.expectedDraftHash === 'string' && req.body.expectedDraftHash.trim()
      ? req.body.expectedDraftHash.trim()
      : null;

  const existingDraft = loadDraftFromDisk();
  if (existingDraft.exists) {
    if (!expectedDraftHash || expectedDraftHash !== existingDraft.draftHash) {
      res.status(409).json({
        success: false,
        conflict: true,
        code: 'DRAFT_CONFLICT',
        error: 'Draft conflict: authoritative draft hash mismatch when discarding draft.',
      });
      return;
    }
    if (
      existingDraft.updatedAt &&
      (!expectedUpdatedAt || expectedUpdatedAt !== existingDraft.updatedAt)
    ) {
      res.status(409).json({
        success: false,
        conflict: true,
        code: 'DRAFT_CONFLICT',
        error: 'Draft conflict: authoritative draft revision timestamp mismatch when discarding draft.',
      });
      return;
    }
  }

  clearDraftOnDisk();
  res.json({ success: true });
});

// 3c. Protected Local CMS Media Library Catalog Endpoints (disabled in production)
app.get('/api/media-library', requireCmsAuth, (_req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Express filesystem media catalog endpoints are disabled in production.',
    });
    return;
  }
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  const items = readLocalMediaLibrary();
  res.json({ success: true, items });
});

app.post('/api/media-library', requireCmsAuth, (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Express filesystem media catalog endpoints are disabled in production.',
    });
    return;
  }
  const storagePath = typeof req.body?.storagePath === 'string' ? req.body.storagePath.trim() : '';
  const publicUrl = typeof req.body?.publicUrl === 'string' ? req.body.publicUrl.trim() : storagePath;
  if (!storagePath) {
    res.status(400).json({ success: false, error: 'storagePath is required.' });
    return;
  }
  const items = readLocalMediaLibrary();
  const idx = items.findIndex((i) => i.storagePath === storagePath);
  const nowIso = new Date().toISOString();
  const existing = idx >= 0 ? items[idx] : null;
  const nextRecord: LocalMediaLibraryRecord = {
    id: existing?.id || `local-${Date.now()}`,
    storagePath,
    publicUrl,
    fileName: String(req.body?.fileName || existing?.fileName || path.basename(storagePath)),
    displayName: String(req.body?.displayName || existing?.displayName || req.body?.fileName || path.basename(storagePath)),
    mediaKind: req.body?.mediaKind === 'video' ? 'video' : existing?.mediaKind || 'image',
    mimeType: String(req.body?.mimeType || existing?.mimeType || 'application/octet-stream'),
    sizeBytes: Number(req.body?.sizeBytes || existing?.sizeBytes || 1),
    width: typeof req.body?.width === 'number' ? req.body.width : existing?.width ?? null,
    height: typeof req.body?.height === 'number' ? req.body.height : existing?.height ?? null,
    aspectRatio: typeof req.body?.aspectRatio === 'string' ? req.body.aspectRatio : existing?.aspectRatio ?? null,
    durationSeconds:
      typeof req.body?.durationSeconds === 'number'
        ? req.body.durationSeconds
        : existing?.durationSeconds ?? null,
    sha256Hash: typeof req.body?.sha256Hash === 'string' ? req.body.sha256Hash : existing?.sha256Hash ?? null,
    isCoverAsset:
      typeof req.body?.isCoverAsset === 'boolean' ? req.body.isCoverAsset : Boolean(existing?.isCoverAsset),
    uploadedBy: existing?.uploadedBy || 'local-admin',
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
    trashedAt: existing?.trashedAt ?? null,
    trashedBy: existing?.trashedBy ?? null,
  };
  if (idx >= 0) items[idx] = nextRecord;
  else items.unshift(nextRecord);
  writeLocalMediaLibrary(items);
  res.json({ success: true, item: nextRecord });
});

app.post('/api/media-library/trash', requireCmsAuth, (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Express filesystem media catalog endpoints are disabled in production.',
    });
    return;
  }
  const storagePath = typeof req.body?.storagePath === 'string' ? req.body.storagePath.trim() : '';
  if (!storagePath) {
    res.status(400).json({ success: false, error: 'storagePath is required.' });
    return;
  }
  const items = readLocalMediaLibrary();
  const idx = items.findIndex((i) => i.storagePath === storagePath);
  if (idx < 0) {
    res.status(404).json({ success: false, error: 'Media item not found.' });
    return;
  }
  const nowIso = new Date().toISOString();
  items[idx] = {
    ...items[idx],
    trashedAt: nowIso,
    trashedBy: 'local-admin',
    updatedAt: nowIso,
  };
  writeLocalMediaLibrary(items);
  res.json({ success: true, item: items[idx] });
});

app.post('/api/media-library/restore', requireCmsAuth, (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Express filesystem media catalog endpoints are disabled in production.',
    });
    return;
  }
  const storagePath = typeof req.body?.storagePath === 'string' ? req.body.storagePath.trim() : '';
  if (!storagePath) {
    res.status(400).json({ success: false, error: 'storagePath is required.' });
    return;
  }
  const items = readLocalMediaLibrary();
  const idx = items.findIndex((i) => i.storagePath === storagePath);
  if (idx < 0) {
    res.status(404).json({ success: false, error: 'Media item not found.' });
    return;
  }
  items[idx] = {
    ...items[idx],
    trashedAt: null,
    trashedBy: null,
    updatedAt: new Date().toISOString(),
  };
  writeLocalMediaLibrary(items);
  res.json({ success: true, item: items[idx] });
});

app.post('/api/media-library/delete', requireCmsAuth, (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production') {
    res.status(403).json({
      success: false,
      error: 'Permanent media deletion is disabled in production. Use Trash and Restore instead.',
    });
    return;
  }

  const storagePath = typeof req.body?.storagePath === 'string' ? req.body.storagePath.trim() : '';
  if (!storagePath) {
    res.status(400).json({ success: false, error: 'storagePath is required.' });
    return;
  }

  const records = readLocalMediaLibrary();
  const existing = records.find((i) => i.storagePath === storagePath);
  if (!existing || !existing.trashedAt) {
    res.status(400).json({
      success: false,
      error: 'Move this asset to Trash before permanently deleting it.',
    });
    return;
  }

  let decodedPath = storagePath;
  try {
    decodedPath = decodeURIComponent(storagePath);
  } catch {
    decodedPath = storagePath;
  }
  const encodedPath = encodeURI(decodedPath);
  const candidates = Array.from(new Set([storagePath, decodedPath, encodedPath].filter(Boolean)));

  const liveSerialized = JSON.stringify(loadContentFromDisk() || {});
  const draftSerialized = JSON.stringify(loadDraftFromDisk().data || {});
  if (
    candidates.some(
      (candidate) => liveSerialized.includes(candidate) || draftSerialized.includes(candidate)
    )
  ) {
    res.status(409).json({
      success: false,
      error: 'Asset is still referenced in live or draft content and cannot be deleted.',
    });
    return;
  }

  if (storagePath.startsWith('/assets/uploads/')) {
    const fileName = path.basename(storagePath);
    const fullPath = path.resolve(UPLOADS_DIR, fileName);
    if (fullPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }
  const next = records.filter((i) => i.storagePath !== storagePath);
  writeLocalMediaLibrary(next);
  res.json({ success: true });
});

// 4. Protected Codebase Save Endpoint (disabled in production)
app.post('/api/save-content', requireCmsAuth, (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Codebase filesystem writes are disabled in production.',
    });
    return;
  }
  if (req.body && typeof req.body.tsContent === 'string') {
    if (!req.body.tsContent.includes('export const CASE_STUDIES')) {
      res.status(400).json({ success: false, error: 'Invalid siteContent.ts payload.' });
      return;
    }
    try {
      const targetPath = path.resolve(process.cwd(), 'src/data/siteContent.ts');
      atomicWriteFileSync(targetPath, req.body.tsContent);
      clearDraftOnDisk();
      contentVersion = Date.now().toString();
      broadcastUpdate(loadContentFromDisk(), contentVersion);
      res.json({
        success: true,
        bytes: req.body.tsContent.length,
        message: 'Successfully written to src/data/siteContent.ts',
      });
      return;
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Failed to save TypeScript content.' });
      return;
    }
  }

  if (req.body && req.body.data && typeof req.body.data === 'object') {
    try {
      const v = saveContentToDisk(req.body.data);
      clearDraftOnDisk();
      res.json({ success: true, version: v });
      return;
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Failed to save data payload.' });
      return;
    }
  }

  res.status(400).json({ success: false, error: 'Missing valid content in payload.' });
});

// 5. Protected & Allowlist-Validated Media Upload Handler (disabled in production)
app.post('/api/upload-media', requireCmsAuth, (req: Request, res: Response) => {
  if (isProd) {
    res.status(403).json({
      success: false,
      error: 'Express local media uploads are disabled in production.',
    });
    return;
  }
  // Disable Node's default request timeout so large multi-hundred-MB video uploads never drop prematurely
  req.setTimeout(0);

  const customFileName = typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : '';

  // Case A: Binary stream upload with x-file-name (atomic temp file write)
  if (customFileName) {
    const sanitized = path.basename(customFileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const ext = path.extname(sanitized).toLowerCase();
    if (!ALLOWED_UPLOAD_EXTS.has(ext)) {
      res.status(400).json({
        success: false,
        error: `Unsupported file extension "${ext}". Allowed images: JPG, PNG, WebP, AVIF. Allowed videos: MP4, M4V, MOV, WebM, MKV, AVI, OGV, 3GP, MPEG.`,
      });
      return;
    }

    const isVideoUpload = ALLOWED_VIDEO_UPLOAD_EXTS.has(ext);
    const maxBytes = isVideoUpload ? MAX_VIDEO_UPLOAD_BYTES : MAX_IMAGE_UPLOAD_BYTES;
    const rawMime =
      typeof req.headers['content-type'] === 'string'
        ? req.headers['content-type'].split(';')[0].trim().toLowerCase()
        : '';
    if (
      rawMime.includes('svg') ||
      rawMime.includes('html') ||
      rawMime.includes('javascript') ||
      rawMime.includes('ecmascript') ||
      rawMime.includes('executable')
    ) {
      res.status(400).json({
        success: false,
        error: `Blocked MIME type "${rawMime}".`,
      });
      return;
    }
    const isAllowedMime =
      !rawMime ||
      rawMime === 'application/octet-stream' ||
      rawMime === 'binary/octet-stream' ||
      (isVideoUpload
        ? ALLOWED_VIDEO_UPLOAD_MIMES.has(rawMime) || rawMime.startsWith('video/')
        : ALLOWED_IMAGE_UPLOAD_MIMES.has(rawMime));

    if (!isAllowedMime) {
      res.status(400).json({
        success: false,
        error: `Unsupported MIME type "${rawMime}" for ${isVideoUpload ? 'video' : 'image'} upload.`,
      });
      return;
    }

    const targetPath = path.resolve(UPLOADS_DIR, sanitized);
    const tempPath = path.resolve(UPLOADS_DIR, `.tmp-${process.pid}-${Date.now()}-${sanitized}`);
    if (
      !targetPath.startsWith(UPLOADS_DIR + path.sep) ||
      !tempPath.startsWith(UPLOADS_DIR + path.sep)
    ) {
      res.status(400).json({ success: false, error: 'Invalid upload file path.' });
      return;
    }

    const fileStream = fs.createWriteStream(tempPath);
    let receivedBytes = 0;
    let failedOrAborted = false;
    let finishedWriting = false;

    const cleanupTemp = () => {
      fs.unlink(tempPath, () => {});
    };

    req.on('data', (chunk: Buffer) => {
      receivedBytes += chunk.length;
      if (receivedBytes > maxBytes && !failedOrAborted) {
        failedOrAborted = true;
        req.unpipe(fileStream);
        fileStream.destroy();
        cleanupTemp();
        if (!res.headersSent) {
          res.status(413).json({
            success: false,
            error: `Upload exceeds ${Math.round(maxBytes / (1024 * 1024))}MB maximum limit.`,
          });
        }
      }
    });

    req.on('aborted', () => {
      if (!finishedWriting) {
        failedOrAborted = true;
        fileStream.destroy();
        cleanupTemp();
      }
    });

    req.on('error', (err) => {
      failedOrAborted = true;
      fileStream.destroy();
      cleanupTemp();
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: err.message });
      }
    });

    fileStream.on('finish', () => {
      finishedWriting = true;
      if (failedOrAborted || res.headersSent) {
        cleanupTemp();
        return;
      }
      try {
        const stats = fs.statSync(tempPath);
        if (stats.size === 0) {
          cleanupTemp();
          res.status(400).json({ success: false, error: 'Uploaded file is empty.' });
          return;
        }
        const fd = fs.openSync(tempPath, 'r');
        const header = Buffer.alloc(64);
        let bytesRead = 0;
        try {
          bytesRead = fs.readSync(fd, header, 0, header.length, 0);
        } finally {
          fs.closeSync(fd);
        }
        if (!matchesMediaSignatureBytes(header.subarray(0, bytesRead), ext)) {
          cleanupTemp();
          res.status(400).json({
            success: false,
            error: `The file contents do not match the ${ext.toUpperCase()} extension.`,
          });
          return;
        }
        fs.renameSync(tempPath, targetPath);
        res.json({
          success: true,
          url: `/assets/uploads/${sanitized}`,
          size: stats.size,
          name: sanitized,
        });
      } catch (err: any) {
        cleanupTemp();
        res.status(500).json({ success: false, error: err?.message || 'Upload finalization failed.' });
      }
    });

    fileStream.on('error', (err) => {
      failedOrAborted = true;
      cleanupTemp();
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: err.message });
      }
    });

    req.pipe(fileStream);
    return;
  }

  // Case B: JSON Base64 upload
  const data = req.body;
  if (data && (data.dataUrl || data.base64)) {
    try {
      const rawName = typeof data.fileName === 'string' ? data.fileName : `media-${Date.now()}.webp`;
      const sanitized = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_');
      const ext = path.extname(sanitized).toLowerCase();
      if (!ALLOWED_UPLOAD_EXTS.has(ext)) {
        res.status(400).json({
          success: false,
          error: `Unsupported file extension "${ext}".`,
        });
        return;
      }

      const isVideoUpload = ALLOWED_VIDEO_UPLOAD_EXTS.has(ext);
      const maxBytes = isVideoUpload ? MAX_VIDEO_UPLOAD_BYTES : MAX_IMAGE_UPLOAD_BYTES;
      const targetPath = path.resolve(UPLOADS_DIR, sanitized);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ success: false, error: 'Invalid upload file path.' });
        return;
      }
      let fileBuffer: Buffer;
      if (typeof data.dataUrl === 'string' && data.dataUrl.includes(';base64,')) {
        const mimeMatch = /^data:([^;]+);base64,/i.exec(data.dataUrl);
        const dataMime = mimeMatch?.[1]?.trim().toLowerCase() || '';
        const isAllowedDataMime =
          !dataMime ||
          (isVideoUpload
            ? ALLOWED_VIDEO_UPLOAD_MIMES.has(dataMime) ||
              (dataMime.startsWith('video/') && !dataMime.includes('svg'))
            : ALLOWED_IMAGE_UPLOAD_MIMES.has(dataMime));
        if (!isAllowedDataMime) {
          res.status(400).json({
            success: false,
            error: `Unsupported media MIME type "${dataMime}".`,
          });
          return;
        }
        const base64Data = data.dataUrl.split(';base64,').pop() || '';
        fileBuffer = Buffer.from(base64Data, 'base64');
      } else {
        fileBuffer = Buffer.from(String(data.base64 || ''), 'base64');
      }

      if (fileBuffer.length === 0 || fileBuffer.length > maxBytes) {
        res.status(400).json({
          success: false,
          error: `Invalid or oversized media payload (max ${Math.round(maxBytes / (1024 * 1024))}MB).`,
        });
        return;
      }
      if (!matchesMediaSignatureBytes(fileBuffer.subarray(0, 64), ext)) {
        res.status(400).json({
          success: false,
          error: `The file contents do not match the ${ext.toUpperCase()} extension.`,
        });
        return;
      }

      atomicWriteFileSync(targetPath, fileBuffer);
      res.json({
        success: true,
        url: `/assets/uploads/${sanitized}`,
        size: fileBuffer.length,
        name: sanitized,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Server upload error' });
    }
    return;
  }

  res.status(400).json({ success: false, error: 'No media file or base64 data provided' });
});

// 6. Bounds-Checked HTTP Range Video Streaming Middleware for /assets/uploads
app.use('/assets/uploads', (req: Request, res: Response, next: NextFunction) => {
  const fileName = path.basename((req.url || '').split('?')[0]);
  if (fileName.startsWith('.tmp-')) {
    res.status(404).end();
    return;
  }
  const filePath = path.resolve(UPLOADS_DIR, fileName);

  if (
    filePath.startsWith(UPLOADS_DIR + path.sep) &&
    fs.existsSync(filePath) &&
    fs.statSync(filePath).isFile()
  ) {
    const ext = path.extname(filePath).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.mp4': 'video/mp4',
      '.m4v': 'video/x-m4v',
      '.webm': 'video/webm',
      '.mov': 'video/quicktime',
      '.ogv': 'video/ogg',
      '.ogg': 'video/ogg',
      '.mkv': 'video/x-matroska',
      '.avi': 'video/x-msvideo',
      '.3gp': 'video/3gpp',
      '.mpeg': 'video/mpeg',
      '.mpg': 'video/mpeg',
      '.webp': 'image/webp',
      '.avif': 'image/avif',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.txt': 'text/plain',
    };

    res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');

    const stat = fs.statSync(filePath);
    const total = stat.size;
    const range = req.headers.range;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }

      let start = match[1] ? parseInt(match[1], 10) : NaN;
      let end = match[2] ? parseInt(match[2], 10) : NaN;

      if (Number.isNaN(start) && !Number.isNaN(end)) {
        // Suffix byte range: bytes=-500
        start = Math.max(0, total - end);
        end = total - 1;
      } else if (!Number.isNaN(start) && Number.isNaN(end)) {
        end = total - 1;
      }

      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start < 0 ||
        end >= total ||
        start > end
      ) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }

      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', end - start + 1);
      const stream = fs.createReadStream(filePath, { start, end });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      stream.pipe(res);
      return;
    }

    res.setHeader('Content-Length', total);
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    stream.pipe(res);
    return;
  }

  next();
});

// Serve other static files from public/assets
app.use('/assets', express.static(path.resolve(process.cwd(), 'public/assets')));

function isCmsAdminRequestUrl(req: Request): boolean {
  const pathName = req.path;
  return (
    pathName === '/admin' ||
    pathName.startsWith('/admin/') ||
    'edit' in req.query ||
    'editor' in req.query ||
    'cms' in req.query
  );
}

function sendRenderedHtmlDocument(req: Request, res: Response, templateHtml: string): void {
  const pathName = req.path;
  const isCmsAdmin = isCmsAdminRequestUrl(req);
  const siteData = hydrateCrawlerSiteData(loadContentFromDisk());

  let renderedHtml = templateHtml;
  if (pathName === '/admin' || pathName.startsWith('/admin/')) {
    renderedHtml = applyAdminNoIndexMeta(templateHtml);
  } else if (pathName === '/privacy' || pathName === '/privacy/') {
    const privacyHtml = injectPrerenderedPrivacyHtml(templateHtml, siteData);
    renderedHtml = isCmsAdmin ? applyAdminNoIndexMeta(privacyHtml) : privacyHtml;
  } else {
    const rootHtml = injectPrerenderedRootHtml(templateHtml, siteData);
    renderedHtml = isCmsAdmin ? applyAdminNoIndexMeta(rootHtml) : rootHtml;
  }

  if (isCmsAdmin) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
    res.setHeader('Cache-Control', 'no-store, private');
  } else {
    res.setHeader('Cache-Control', 'no-cache');
  }
  res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(renderedHtml);
}

app.get('/llms.txt', (_req: Request, res: Response) => {
  const siteData = hydrateCrawlerSiteData(loadContentFromDisk());
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.send(renderLlmsMarkdown(siteData));
});

function getLiveSitemapLastModIso(): string {
  const candidates = [
    DATA_FILE,
    path.resolve(process.cwd(), 'src/data/siteContent.ts'),
    path.resolve(process.cwd(), 'src/components/PrivacyNotice.tsx'),
    path.resolve(process.cwd(), 'src/utils/seoRoutes.ts'),
    path.resolve(process.cwd(), 'index.html'),
    path.resolve(process.cwd(), 'dist/sitemap.xml'),
  ];
  let latestMs = 0;
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const stat = fs.statSync(filePath);
        if (stat.mtimeMs > latestMs) {
          latestMs = stat.mtimeMs;
        }
      }
    } catch {
      // ignore stat errors
    }
  }
  return new Date(latestMs > 0 ? latestMs : Date.now()).toISOString();
}

app.get('/sitemap.xml', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.send(renderSitemapXml(getLiveSitemapLastModIso()));
});

// 7. Mount Vite in Dev or Serve Static dist in Production
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.get(['/', '/index.html', '/privacy', '/privacy/', '/admin', '/admin/*'], async (req: Request, res: Response, next: NextFunction) => {
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const rawTemplate = fs.readFileSync(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        sendRenderedHtmlDocument(req, res, transformed);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const distIndexPath = path.join(distPath, 'index.html');
    app.use(express.static(distPath, { index: false }));
    app.get('*', (req: Request, res: Response) => {
      const templateHtml = fs.existsSync(distIndexPath)
        ? fs.readFileSync(distIndexPath, 'utf-8')
        : '';
      if (!templateHtml) {
        res.status(404).send('Not found');
        return;
      }
      sendRenderedHtmlDocument(req, res, templateHtml);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SGS Live Server] Running at http://localhost:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

export { app };

if (process.env.SGS_NO_AUTO_LISTEN !== '1') {
  startServer().catch((err) => {
    console.error('Fatal error starting server:', err);
    process.exit(1);
  });
}
