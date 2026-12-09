import { generateSiteContentTs, type SiteData } from '../data/contentSerializer.ts';
import {
  getSupabaseClient,
  SUPABASE_SITE_ROW_ID,
} from './supabase.ts';

export async function publishLiveCmsSnapshot(options: {
  cleanSnapshot: SiteData;
  storageBackend: 'supabase' | 'server';
  adminEmail: string | null;
  saveToServer: (snapshot?: SiteData) => Promise<{ success: boolean; message?: string }>;
  getCmsAuthHeaders: () => Record<string, string>;
}): Promise<{ success: boolean; message: string; bytes?: number }> {
  const { cleanSnapshot, storageBackend, adminEmail, saveToServer, getCmsAuthHeaders } = options;
  const saveResult = await saveToServer(cleanSnapshot);

  if (storageBackend === 'supabase') {
    if (!saveResult.success) {
      return {
        success: false,
        message: saveResult.message || 'Failed to save snapshot before publishing.',
      };
    }

    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const { error: versionError } = await supabase.from('site_content_versions').insert({
        content_id: SUPABASE_SITE_ROW_ID,
        data: cleanSnapshot,
        created_by: sessionData.session?.user?.email || adminEmail || 'admin',
      });
      if (versionError) {
        console.warn('Supabase version snapshot warning:', versionError.message);
      }
    }

    return {
      success: true,
      message: 'Published Live to Supabase across all devices & deployments',
    };
  }

  const tsCode = generateSiteContentTs(cleanSnapshot);
  try {
    const res = await fetch('/api/save-content', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getCmsAuthHeaders(),
      },
      body: JSON.stringify({ tsContent: tsCode }),
    });

    if (res.ok) {
      const data = await res.json();
      return {
        success: true,
        message: data.message || 'Published 24/7 Live to Server & Codebase',
        bytes: data.bytes,
      };
    }
    return {
      success: false,
      message: saveResult.message || 'Authorization required or codebase write failed.',
    };
  } catch {
    return {
      success: false,
      message: 'Connect Supabase environment variables to publish live on static hosting.',
    };
  }
}
