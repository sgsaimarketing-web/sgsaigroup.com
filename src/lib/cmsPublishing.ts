import { generateSiteContentTs, type SiteData } from '../data/contentSerializer.ts';
import {
  getSupabaseClient,
  SUPABASE_DRAFT_ROW_ID,
  SUPABASE_SITE_ROW_ID,
} from './supabase.ts';

export async function publishLiveCmsSnapshot(options: {
  cleanSnapshot: SiteData;
  storageBackend: 'supabase' | 'server';
  adminEmail: string | null;
  saveDraftToServer: (snapshot?: SiteData) => Promise<{ success: boolean; message?: string }>;
  saveLiveToServer: (snapshot?: SiteData) => Promise<{ success: boolean; message?: string }>;
  getCmsAuthHeaders: () => Record<string, string>;
}): Promise<{ success: boolean; message: string; bytes?: number }> {
  const {
    cleanSnapshot,
    storageBackend,
    adminEmail,
    saveDraftToServer,
    saveLiveToServer,
    getCmsAuthHeaders,
  } = options;
  const draftResult = await saveDraftToServer(cleanSnapshot);

  if (storageBackend === 'supabase') {
    if (!draftResult.success) {
      return {
        success: false,
        message: draftResult.message || 'Failed to save the private draft before publishing.',
      };
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      return { success: false, message: 'Supabase client is unavailable.' };
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      return { success: false, message: 'Administrator session expired. Sign in again.' };
    }

    // Preserve the currently public version before replacing it. A rollback restores
    // this snapshot into the private draft, never directly into production.
    const { data: currentLive, error: liveReadError } = await supabase
      .from('site_content')
      .select('data')
      .eq('id', SUPABASE_SITE_ROW_ID)
      .maybeSingle();
    if (liveReadError) {
      return { success: false, message: `Unable to read current live content: ${liveReadError.message}` };
    }

    if (currentLive?.data) {
      const { error: versionError } = await supabase.from('site_content_versions').insert({
        content_id: SUPABASE_SITE_ROW_ID,
        data: currentLive.data,
        created_by: sessionData.session.user?.email || adminEmail || 'admin',
      });
      if (versionError) {
        return {
          success: false,
          message: `Unable to create the required rollback snapshot: ${versionError.message}`,
        };
      }

      // Clear active remote draft now that changes are live
      await supabase
        .from('site_content')
        .delete()
        .eq('id', SUPABASE_DRAFT_ROW_ID);
    }

    const liveResult = await saveLiveToServer(cleanSnapshot);
    if (!liveResult.success) {
      return {
        success: false,
        message: liveResult.message || 'Publishing the live record failed.',
      };
    }

    // A successful publish consumes the private draft. Failure to remove it is
    // non-destructive, so publishing remains successful while the warning is logged.
    const { error: draftDeleteError } = await supabase
      .from('site_content')
      .delete()
      .eq('id', SUPABASE_DRAFT_ROW_ID);
    if (draftDeleteError) {
      console.warn('Published successfully, but draft cleanup failed:', draftDeleteError.message);
    }

    return {
      success: true,
      message: 'Published live with a rollback snapshot. The private draft was cleared.',
    };
  }

  const liveResult = await saveLiveToServer(cleanSnapshot);
  if (!liveResult.success) {
    return {
      success: false,
      message: liveResult.message || 'Failed to publish the local live record.',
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
      message: liveResult.message || 'Authorization required or codebase write failed.',
    };
  } catch {
    return {
      success: false,
      message: 'Connect Supabase environment variables to publish live on static hosting.',
    };
  }
}
