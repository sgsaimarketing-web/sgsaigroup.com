import React, { useState, useCallback, useEffect } from 'react';
import { useSiteContent } from '../../context/ContentContext.tsx';
import {
  Mail,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Inbox,
} from 'lucide-react';
import { BrandAuditDeliverable, ContactDetail } from '../../data/siteContent.ts';
import { DEFAULT_BRAND_AUDIT_CONTENT } from '../../utils/brandAudit.ts';
import { DeviceLayoutControl } from './DeviceLayoutControl.tsx';
import { getSupabaseClient } from '../../lib/supabase.ts';

interface EnquiryAdminRow {
  id: string;
  created_at: string;
  name: string;
  email: string;
  phone_or_whatsapp: string | null;
  engagement_pathway: string | null;
  service_category: string;
  message: string;
  status: 'new' | 'contacted' | 'qualified' | 'archived';
  notification_status: 'pending' | 'sent' | 'failed' | 'skipped';
  notification_attempts: number;
  notification_error: string | null;
  notification_message_id: string | null;
}

export const ContactEditor: React.FC = () => {
  const { siteData, updateContact, updateConfig, storageBackend, isAuthorized } = useSiteContent();
  const contact = siteData.contact;
  const config = siteData.config;

  const [enquiries, setEnquiries] = useState<EnquiryAdminRow[]>([]);
  const [enquiriesLoading, setEnquiriesLoading] = useState(false);
  const [enquiriesNotice, setEnquiriesNotice] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const loadEnquiries = useCallback(async () => {
    if (storageBackend !== 'supabase' || !isAuthorized) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setEnquiriesLoading(true);
    setEnquiriesNotice(null);
    try {
      const { data, error } = await supabase
        .from('contact_enquiries')
        .select(
          'id, created_at, name, email, phone_or_whatsapp, engagement_pathway, service_category, message, status, notification_status, notification_attempts, notification_error, notification_message_id'
        )
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) {
        if (error.code === '42P01' || error.message.includes('contact_enquiries')) {
          setEnquiriesNotice(
            'The private contact_enquiries table is not created yet. Run the SQL migration in Supabase SQL Editor first.'
          );
        } else {
          setEnquiriesNotice(`Unable to load enquiries: ${error.message}`);
        }
        setEnquiries([]);
      } else {
        setEnquiries((data as EnquiryAdminRow[]) || []);
      }
    } catch (err: any) {
      setEnquiriesNotice(err?.message || 'Failed to query enquiries.');
    } finally {
      setEnquiriesLoading(false);
    }
  }, [storageBackend, isAuthorized]);

  useEffect(() => {
    if (storageBackend === 'supabase' && isAuthorized) {
      void loadEnquiries();
    }
  }, [storageBackend, isAuthorized, loadEnquiries]);

  const handleStatusChange = async (id: string, status: EnquiryAdminRow['status']) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { error } = await supabase.from('contact_enquiries').update({ status }).eq('id', id);
    if (!error) {
      setEnquiries((prev) => prev.map((row) => (row.id === id ? { ...row, status } : row)));
    } else {
      setEnquiriesNotice(`Status update failed: ${error.message}`);
    }
  };

  const handleRetryAlert = async (id: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setRetryingId(id);
    setEnquiriesNotice(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setEnquiriesNotice('Active Supabase admin session required to retry email alerts.');
        return;
      }

      const res = await fetch('/api/enquiry-retry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ enquiryId: id }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        notification_status?: EnquiryAdminRow['notification_status'];
        error?: string;
      };
      if (!res.ok && !json.success) {
        setEnquiriesNotice(json.error || `Retry failed (HTTP ${res.status}).`);
      }
      await loadEnquiries();
    } catch (err: any) {
      setEnquiriesNotice(err?.message || 'Network error retrying email notification.');
    } finally {
      setRetryingId(null);
    }
  };

  const updateDetail = (index: number, patch: Partial<ContactDetail>) => {
    const details = [...contact.details];
    details[index] = { ...details[index], ...patch };
    updateContact({ details });
  };

  const moveDetail = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= contact.details.length) return;
    const details = [...contact.details];
    const temp = details[index];
    details[index] = details[targetIdx];
    details[targetIdx] = temp;
    updateContact({ details });
  };

  const removeDetail = (index: number) => {
    if (contact.details.length <= 1) return;
    const details = contact.details.filter((_, i) => i !== index);
    updateContact({ details });
  };

  const addDetail = () => {
    const newDetail: ContactDetail = {
      label: 'Direct Channel',
      value: '+60 11-0000 0000',
      subtext: 'Direct Client Relations',
      href: 'tel:+601100000000',
      type: 'tel',
    };
    updateContact({ details: [...contact.details, newDetail] });
  };

  const brandAudit = contact.brandAudit || DEFAULT_BRAND_AUDIT_CONTENT;

  const updateBrandAudit = (patch: Partial<typeof DEFAULT_BRAND_AUDIT_CONTENT>) => {
    updateContact({
      brandAudit: {
        ...brandAudit,
        ...patch,
      },
    });
  };

  const updateDeliverable = (index: number, patch: Partial<BrandAuditDeliverable>) => {
    const deliverables = [...(brandAudit.deliverables || [])];
    if (!deliverables[index]) return;
    deliverables[index] = { ...deliverables[index], ...patch };
    updateBrandAudit({ deliverables });
  };

  return (
    <div className="space-y-6 text-sm">
      <div className="rounded-xl border border-white/10 bg-[#161B22] p-4">
        <h3 className="font-display text-base font-bold text-white flex items-center gap-2 mb-4">
          <Mail className="size-4 text-[#2563EB]" />
          Section 06 · Contact & Conversion Copy
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
              Index Number
            </label>
            <input
              type="text"
              value={contact.num}
              onChange={(e) => updateContact({ num: e.target.value })}
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
              Eyebrow Label
            </label>
            <input
              type="text"
              value={contact.eyebrow}
              onChange={(e) => updateContact({ eyebrow: e.target.value })}
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        <div className="mb-4">
          <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
            Section Headline
          </label>
          <input
            type="text"
            value={contact.headline}
            onChange={(e) => updateContact({ headline: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
            Intro Invitation Text
          </label>
          <textarea
            rows={2}
            value={contact.intro}
            onChange={(e) => updateContact({ intro: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-[#2563EB] focus:outline-none leading-relaxed"
          />
        </div>
      </div>

      {/* Per-Device Layout Controls */}
      <DeviceLayoutControl
        title="Section 06 Layout by Device"
        value={contact.responsiveLayout}
        onChange={(next) => updateContact({ responsiveLayout: next })}
      />

      {/* Verified Contact Details Channels */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
            Verified Contact Coordinates ({contact.details.length})
          </h4>
          <button
            type="button"
            onClick={addDetail}
            className="flex items-center gap-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-2.5 py-1 text-xs font-semibold text-white shadow-sm transition"
          >
            <Plus className="size-3.5" />
            Add Channel
          </button>
        </div>

        {contact.details.map((detail, idx) => (
          <div key={idx} className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-white text-sm">
                Channel 0{idx + 1} · {detail.label}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Move Up"
                  disabled={idx === 0}
                  onClick={() => moveDetail(idx, 'up')}
                  className="p-1 rounded bg-white/5 hover:bg-white/10 text-white/60 hover:text-white disabled:opacity-20"
                >
                  <ArrowUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  title="Move Down"
                  disabled={idx === contact.details.length - 1}
                  onClick={() => moveDetail(idx, 'down')}
                  className="p-1 rounded bg-white/5 hover:bg-white/10 text-white/60 hover:text-white disabled:opacity-20"
                >
                  <ArrowDown className="size-3.5" />
                </button>
                <button
                  type="button"
                  title="Delete Channel"
                  disabled={contact.details.length <= 1}
                  onClick={() => removeDetail(idx)}
                  className="p-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 ml-1 disabled:opacity-20 disabled:pointer-events-none"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-white/60 mb-1">Channel Label</label>
                <input
                  type="text"
                  value={detail.label}
                  onChange={(e) => updateDetail(idx, { label: e.target.value })}
                  className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-white/60 mb-1">Display Value</label>
                <input
                  type="text"
                  value={detail.value}
                  onChange={(e) => updateDetail(idx, { value: e.target.value })}
                  className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-white/60 mb-1">Role Subtext</label>
                <input
                  type="text"
                  value={detail.subtext || ''}
                  onChange={(e) => updateDetail(idx, { subtext: e.target.value })}
                  placeholder="e.g. Founder · AI Business Solutions Consultant"
                  className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-white/60 mb-1">Action Link (Href)</label>
                <input
                  type="text"
                  value={detail.href || ''}
                  onChange={(e) => updateDetail(idx, { href: e.target.value })}
                  placeholder="tel:+60... or mailto:..."
                  className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Inquiry Form Card Settings */}
      <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
        <h4 className="font-display font-bold text-white text-sm">
          Inquiry Card & Form Settings
        </h4>

        <div>
          <label className="block text-xs text-white/60 mb-1">Card Title</label>
          <input
            type="text"
            value={contact.cardTitle}
            onChange={(e) => updateContact({ cardTitle: e.target.value })}
            className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs text-white/60 mb-1">Card Instructions</label>
          <textarea
            rows={2}
            value={contact.cardIntro}
            onChange={(e) => updateContact({ cardIntro: e.target.value })}
            className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-white/60 mb-1">Recipient Email</label>
            <input
              type="email"
              value={contact.recipientEmail || config.email}
              onChange={(e) => {
                const nextEmail = e.target.value;
                updateContact({ recipientEmail: nextEmail });
                updateConfig({ email: nextEmail });
              }}
              className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-white/60 mb-1">Regional Coverage</label>
            <input
              type="text"
              value={config.regions}
              onChange={(e) => updateConfig({ regions: e.target.value })}
              className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Complimentary 2-Page Brand Audit Invitation Settings */}
      <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
        <h4 className="font-display font-bold text-white text-sm">
          Complimentary 2-Page Brand Audit Invitation
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-white/60 mb-1">Eyebrow</label>
            <input
              type="text"
              value={brandAudit.eyebrow}
              onChange={(e) => updateBrandAudit({ eyebrow: e.target.value })}
              className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-white/60 mb-1">Primary CTA Label</label>
            <input
              type="text"
              value={brandAudit.ctaLabel}
              onChange={(e) => updateBrandAudit({ ctaLabel: e.target.value })}
              className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-white/60 mb-1">Audit Headline</label>
          <input
            type="text"
            value={brandAudit.headline}
            onChange={(e) => updateBrandAudit({ headline: e.target.value })}
            className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs text-white/60 mb-1">Description</label>
          <textarea
            rows={2}
            value={brandAudit.description}
            onChange={(e) => updateBrandAudit({ description: e.target.value })}
            className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs text-white/60 mb-1">Supporting Line (Optional)</label>
          <input
            type="text"
            value={brandAudit.supportingLine || ''}
            onChange={(e) => updateBrandAudit({ supportingLine: e.target.value })}
            className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        {(brandAudit.deliverables || []).map((item, idx) => (
          <div key={idx} className="rounded-lg border border-white/10 bg-black/30 p-3 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-white/60 mb-1">Deliverable Label</label>
                <input
                  type="text"
                  value={item.num}
                  onChange={(e) => updateDeliverable(idx, { num: e.target.value })}
                  className="w-full rounded bg-black/50 border border-white/10 px-2 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-white/60 mb-1">Deliverable Title</label>
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) => updateDeliverable(idx, { title: e.target.value })}
                  className="w-full rounded bg-black/50 border border-white/10 px-2 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-white/60 mb-1">Deliverable Description</label>
              <textarea
                rows={2}
                value={item.description}
                onChange={(e) => updateDeliverable(idx, { description: e.target.value })}
                className="w-full rounded bg-black/50 border border-white/10 px-2 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>
        ))}

        <div>
          <label className="block text-xs text-white/60 mb-1">Qualification Note</label>
          <input
            type="text"
            value={brandAudit.qualificationNote}
            onChange={(e) => updateBrandAudit({ qualificationNote: e.target.value })}
            className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>
      </div>

      {/* Authenticated Admin Enquiry & Notification Recovery */}
      {storageBackend === 'supabase' && isAuthorized && (
        <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-display font-bold text-white text-sm flex items-center gap-2">
              <Inbox className="size-4 text-[#2563EB]" />
              Recent Enquiries &amp; Email Alert Status
            </h4>
            <button
              type="button"
              onClick={loadEnquiries}
              disabled={enquiriesLoading}
              className="inline-flex items-center gap-1 rounded bg-white/10 hover:bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
            >
              <RefreshCw className={`size-3 ${enquiriesLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {enquiriesNotice && (
            <p className="rounded bg-amber-500/10 border border-amber-400/20 px-3 py-2 text-[11px] text-amber-200 leading-relaxed">
              {enquiriesNotice}
            </p>
          )}

          {!enquiriesLoading && enquiries.length === 0 && !enquiriesNotice && (
            <p className="text-xs text-white/50">No saved enquiries found yet.</p>
          )}

          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {enquiries.map((row) => {
              const alertFailedOrPending =
                row.notification_status === 'failed' ||
                row.notification_status === 'pending' ||
                row.notification_status === 'skipped';

              return (
                <div
                  key={row.id}
                  className="rounded-lg border border-white/10 bg-black/40 p-3 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">
                        {row.name} · <span className="text-white/60 font-normal">{row.email}</span>
                      </p>
                      <p className="text-[11px] text-sky-300 mt-0.5">
                        {row.service_category}
                        {row.engagement_pathway ? ` · ${row.engagement_pathway}` : ''}
                      </p>
                    </div>
                    <select
                      aria-label={`Status for ${row.name}`}
                      value={row.status}
                      onChange={(e) =>
                        handleStatusChange(row.id, e.target.value as EnquiryAdminRow['status'])
                      }
                      className="rounded bg-[#0D1117] border border-white/15 px-2 py-1 text-[11px] text-white"
                    >
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="qualified">Qualified</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  <p className="text-[11px] text-white/75 line-clamp-2 leading-relaxed">
                    {row.message}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5">
                    <div className="flex items-center gap-1.5 text-[11px]">
                      {row.notification_status === 'sent' ? (
                        <span
                          className="inline-flex items-center gap-1 text-emerald-400 font-medium"
                          title="Accepted by Resend API (queued). Check Resend Dashboard Logs to confirm final inbox delivery."
                        >
                          <CheckCircle2 className="size-3.5" />
                          Resend Accepted ({row.notification_attempts})
                          {row.notification_message_id ? ` · ${row.notification_message_id.slice(0, 12)}` : ''}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                          <AlertTriangle className="size-3.5" />
                          Alert: {row.notification_status} ({row.notification_attempts})
                        </span>
                      )}
                    </div>

                    {alertFailedOrPending && (
                      <button
                        type="button"
                        onClick={() => handleRetryAlert(row.id)}
                        disabled={retryingId === row.id}
                        className="rounded bg-[#2563EB] hover:bg-[#1D4ED8] px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                      >
                        {retryingId === row.id ? 'Retrying...' : 'Retry Email Alert'}
                      </button>
                    )}
                  </div>

                  {row.notification_error && row.notification_status !== 'sent' && (
                    <p className="text-[10px] text-red-300 break-words">
                      {row.notification_error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
