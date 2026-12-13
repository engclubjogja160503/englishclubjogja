"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Camera,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Heart,
  Image as ImageIcon,
  Loader2,
  Lock,
  LogIn,
  Maximize2,
  Search,
  Send,
  Shield,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import { createClient } from "@/lib/supabase/client";
import {
  STATUS_LABEL,
  WRAPPED_BUCKET,
  WRAPPED_CAMPAIGN_ID,
  WRAPPED_TABLE,
  type PublicationStatus,
  type SubmissionType,
  type WrappedCampaign,
  type WrappedSubmission,
  downloadCsv,
  formatWrappedDate,
  isCampaignOpen,
  shortId,
  triggerDownload,
} from "@/lib/wrapped";

/**
 * /admin/2026-wrapped — seasonal management page for ECJ 2026 Wrapped.
 * Access: src/proxy.ts sends signed-out visitors to /login; this page then
 * checks profiles.is_admin, and the database rules (public.is_admin()) are
 * what actually protect the data. Submissions carry no account identity.
 */

type Tab = "future_self_wish" | "ecj_wish" | "ecj_memory";
type AuthState = "loading" | "signed-out" | "denied" | "admin";

const TABS: { id: Tab; label: string; short: string }[] = [
  { id: "future_self_wish", label: "Future Self Wishes", short: "Future Self" },
  { id: "ecj_wish", label: "Wishes for ECJ", short: "Wishes" },
  { id: "ecj_memory", label: "ECJ Memories", short: "Memories" },
];

const COLUMNS = "id, submission_type, content, contributor_name, image_path, social_media_consent, publication_status, created_at, updated_at";
const PAGE = 1000;
const SIGNED_URL_TTL = 60 * 60; // 1 hour for viewing
const EXPORT_URL_TTL = 60 * 60 * 24 * 7; // 7 days for content-planning exports

/** "2026-12-12" for a date in Jakarta time. */
const jakartaDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

export default function WrappedAdminPage() {
  const supabase = useMemo(() => createClient(), []);
  const [auth, setAuth] = useState<AuthState>("loading");
  const [campaign, setCampaign] = useState<WrappedCampaign | null>(null);
  const [rows, setRows] = useState<WrappedSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState<Tab>("future_self_wish");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PublicationStatus>("all");
  const [consentFilter, setConsentFilter] = useState<"all" | "yes" | "no">("all");
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [detail, setDetail] = useState<WrappedSubmission | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<WrappedSubmission | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const notify = useCallback((kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const load = useCallback(async () => {
    const { data: c, error: cErr } = await supabase.from("ecj_wrapped_campaigns").select("*").eq("id", WRAPPED_CAMPAIGN_ID).maybeSingle();
    const all: WrappedSubmission[] = [];
    let error = cErr;
    for (let start = 0; !error; start += PAGE) {
      const res = await supabase
        .from(WRAPPED_TABLE)
        .select(COLUMNS)
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, start + PAGE - 1);
      if (res.error) error = res.error;
      const batch = (res.data || []) as WrappedSubmission[];
      all.push(...batch);
      if (batch.length < PAGE) break;
    }
    setLoadError("");
    if (error) {
      setLoadError("Couldn't load the time capsule. Has supabase/add-2026-wrapped.sql been run?");
    }
    setCampaign((c as WrappedCampaign | null) ?? null);
    setRows(all);
    setLoading(false);
  }, [supabase]);

  // ── Who is this? Admins get the data straight away. ──
  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return setAuth("signed-out");
      const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", data.user.id).single();
      const admin = profile?.is_admin === true;
      setAuth(admin ? "admin" : "denied");
      if (admin) load();
    });
  }, [supabase, load]);

  // ── Signed URLs for memory photos (private bucket) ──
  useEffect(() => {
    const paths = rows.filter((r) => r.image_path && !photoUrls[r.image_path]).map((r) => r.image_path!) ;
    if (!paths.length) return;
    supabase.storage
      .from(WRAPPED_BUCKET)
      .createSignedUrls(paths, SIGNED_URL_TTL)
      .then(({ data }) => {
        if (!data) return;
        setPhotoUrls((prev) => {
          const next = { ...prev };
          for (const item of data) if (item.path && item.signedUrl) next[item.path] = item.signedUrl;
          return next;
        });
      });
  }, [rows, photoUrls, supabase]);

  // ── Derived ──
  const byType = useMemo(() => {
    const m: Record<SubmissionType, WrappedSubmission[]> = { future_self_wish: [], ecj_wish: [], ecj_memory: [] };
    for (const r of rows) m[r.submission_type]?.push(r);
    return m;
  }, [rows]);

  const stats = useMemo(
    () => ({
      total: rows.length,
      future: byType.future_self_wish.length,
      wishes: byType.ecj_wish.length,
      memories: byType.ecj_memory.length,
      photos: byType.ecj_memory.filter((r) => r.image_path).length,
      consent: byType.ecj_memory.filter((r) => r.social_media_consent).length,
    }),
    [rows, byType]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return byType[tab].filter((r) => {
      const day = jakartaDay(r.created_at);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (q && !r.content.toLowerCase().includes(q) && !(r.contributor_name || "").toLowerCase().includes(q)) return false;
      if (tab === "ecj_memory") {
        if (statusFilter !== "all" && r.publication_status !== statusFilter) return false;
        if (consentFilter === "yes" && !r.social_media_consent) return false;
        if (consentFilter === "no" && r.social_media_consent) return false;
      }
      return true;
    });
  }, [byType, tab, query, from, to, statusFilter, consentFilter]);

  const filtersActive = !!(query || from || to || statusFilter !== "all" || consentFilter !== "all");
  const resetFilters = () => {
    setQuery("");
    setFrom("");
    setTo("");
    setStatusFilter("all");
    setConsentFilter("all");
  };

  // ── Actions ──
  async function setStatus(row: WrappedSubmission, status: PublicationStatus) {
    if (status !== "new" && !row.social_media_consent) {
      notify("err", "This contributor didn't agree to social media, so it can't be selected or published.");
      return;
    }
    setBusy(row.id);
    const { error } = await supabase.from(WRAPPED_TABLE).update({ publication_status: status }).eq("id", row.id);
    setBusy(null);
    if (error) return notify("err", "Couldn't update the status. Please try again.");
    setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, publication_status: status } : r)));
    setDetail((d) => (d && d.id === row.id ? { ...d, publication_status: status } : d));
    notify("ok", `Marked as “${STATUS_LABEL[status]}”.`);
  }

  async function remove(row: WrappedSubmission) {
    setBusy(row.id);
    const { error } = await supabase.from(WRAPPED_TABLE).delete().eq("id", row.id);
    if (!error && row.image_path) {
      await supabase.storage.from(WRAPPED_BUCKET).remove([row.image_path]);
    }
    setBusy(null);
    setConfirmDelete(null);
    if (error) return notify("err", "Couldn't delete it. Please try again.");
    setRows((rs) => rs.filter((r) => r.id !== row.id));
    setDetail((d) => (d?.id === row.id ? null : d));
    notify("ok", "Submission deleted.");
  }

  async function downloadPhoto(row: WrappedSubmission) {
    if (!row.image_path) return;
    setBusy(row.id + "-dl");
    const { data, error } = await supabase.storage.from(WRAPPED_BUCKET).download(row.image_path);
    setBusy(null);
    if (error || !data) return notify("err", "Couldn't download the photo.");
    const who = (row.contributor_name || "memory").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "memory";
    triggerDownload(data, `ecj-2026-memory-${who}-${shortId(row.id)}.jpg`);
  }

  function exportTab() {
    const stamp = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
    if (tab === "ecj_memory") {
      downloadCsv(
        `ecj-2026-memories-${stamp}.csv`,
        ["ID", "Submitted (WIB)", "Contributor", "Memory", "Has photo", "Social media consent", "Status"],
        visible.map((r) => [
          r.id,
          formatWrappedDate(r.created_at, true),
          r.contributor_name,
          r.content,
          r.image_path ? "Yes" : "No",
          r.social_media_consent ? "Yes" : "No",
          STATUS_LABEL[r.publication_status || "new"],
        ])
      );
    } else {
      const name = tab === "future_self_wish" ? "future-self-wishes" : "wishes-for-ecj";
      downloadCsv(
        `ecj-2026-${name}-${stamp}.csv`,
        ["ID", "Submitted on", "Message"],
        visible.map((r) => [r.id, formatWrappedDate(r.created_at), r.content])
      );
    }
    notify("ok", `Exported ${visible.length} row${visible.length === 1 ? "" : "s"}.`);
  }

  async function exportContentPlan() {
    setBusy("plan");
    const list = byType.ecj_memory.filter((r) => r.social_media_consent);
    const paths = list.filter((r) => r.image_path).map((r) => r.image_path!);
    const urls: Record<string, string> = {};
    if (paths.length) {
      const { data } = await supabase.storage.from(WRAPPED_BUCKET).createSignedUrls(paths, EXPORT_URL_TTL);
      for (const item of data || []) if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
    }
    setBusy(null);
    const stamp = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
    downloadCsv(
      `ecj-2026-content-plan-${stamp}.csv`,
      ["ID", "Status", "Contributor (credit as)", "Memory", "Image URL (valid 7 days)", "Submitted (WIB)"],
      list.map((r) => [
        r.id,
        STATUS_LABEL[r.publication_status || "new"],
        r.contributor_name,
        r.content,
        r.image_path ? urls[r.image_path] || "" : "",
        formatWrappedDate(r.created_at, true),
      ])
    );
    notify("ok", `Exported ${list.length} consented memor${list.length === 1 ? "y" : "ies"} with image links.`);
  }

  async function updateCampaign(patch: Partial<Pick<WrappedCampaign, "is_open" | "deadline" | "intro">>) {
    setBusy("campaign");
    const { data, error } = await supabase
      .from("ecj_wrapped_campaigns")
      .update(patch)
      .eq("id", WRAPPED_CAMPAIGN_ID)
      .select("*")
      .maybeSingle();
    setBusy(null);
    if (error || !data) return notify("err", "Couldn't save the campaign settings.");
    setCampaign(data as WrappedCampaign);
    notify("ok", "Campaign settings saved.");
  }

  // ── Gates ──
  if (auth === "loading") {
    return (
      <Shell>
        <div className="flex-1 flex items-center justify-center py-32">
          <Loader2 size={32} className="animate-spin text-[#F47B20]" aria-label="Loading" />
        </div>
      </Shell>
    );
  }
  if (auth === "signed-out" || auth === "denied") {
    return (
      <Shell>
        <div className="flex-1 flex items-center justify-center px-4 py-24">
          <div className="max-w-md w-full bg-white border-2 border-[#1A1A1A] rounded-md p-8 shadow-[5px_5px_0_#1A1A1A] text-center">
            {auth === "signed-out" ? (
              <>
                <LogIn size={40} className="mx-auto mb-4 text-[#F47B20]" aria-hidden="true" />
                <h1 className="font-display font-bold text-2xl text-[#1A1A1A] mb-2">Admins only</h1>
                <p className="text-[#4B5563] mb-6">Sign in with an admin account to manage 2026 Wrapped.</p>
                <Link href="/login" className="inline-flex px-6 py-3 bg-[#F47B20] hover:bg-[#D96A15] text-white font-semibold rounded-md border-2 border-[#1A1A1A]">
                  Sign in
                </Link>
              </>
            ) : (
              <>
                <Shield size={40} className="mx-auto mb-4 text-[#DC2626]" aria-hidden="true" />
                <h1 className="font-display font-bold text-2xl text-[#1A1A1A] mb-2">Access denied</h1>
                <p className="text-[#4B5563] mb-6">This page is for ECJ admins only.</p>
                <Link href="/" className="inline-flex px-6 py-3 bg-[#F47B20] hover:bg-[#D96A15] text-white font-semibold rounded-md border-2 border-[#1A1A1A]">
                  Back to home
                </Link>
              </>
            )}
          </div>
        </div>
      </Shell>
    );
  }

  const open = isCampaignOpen(campaign);

  return (
    <Shell>
      <main className="flex-1 px-4 sm:px-6 py-8 sm:py-10">
        <div className="max-w-6xl mx-auto flex flex-col gap-8">
          {/* Header */}
          <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <Link href="/admin" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6B7280] hover:text-[#D96A15] mb-3">
                <ArrowLeft size={15} aria-hidden="true" /> Admin dashboard
              </Link>
              <p className="eyebrow text-[#B4570F]">Seasonal · {campaign?.campaign_year ?? 2026}</p>
              <h1 className="font-display font-extrabold text-[clamp(2rem,4.4vw,3rem)] leading-[0.95] text-[#1A1A1A]">
                2026 Wrapped <span className="font-hand font-bold text-[#F47B20] text-[0.8em] align-middle">time capsule</span>
              </h1>
            </div>
            <Link href="/2026-wrapped" target="_blank" className="inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2.5 border-2 border-[#1A1A1A] rounded-md bg-white hover:bg-[#F5F0E8] text-sm font-semibold text-[#1A1A1A]">
              Open public page ↗
            </Link>
          </header>

          {loadError && (
            <p role="alert" className="p-3 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
              {loadError}
            </p>
          )}

          <CampaignPanel key={campaign?.updated_at ?? "none"} campaign={campaign} open={open} saving={busy === "campaign"} onSave={updateCampaign} />

          {/* Stats */}
          <section aria-label="Summary" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <Stat label="Total submissions" value={stats.total} icon={<Sparkles size={16} />} accent="#1A1A1A" loading={loading} />
            <Stat label="Future Self Wishes" value={stats.future} icon={<Lock size={16} />} accent="#3B7DD8" loading={loading} />
            <Stat label="Wishes for ECJ" value={stats.wishes} icon={<Heart size={16} />} accent="#3B7DD8" loading={loading} />
            <Stat label="ECJ Memories" value={stats.memories} icon={<CalendarDays size={16} />} accent="#F47B20" loading={loading} />
            <Stat label="Photos uploaded" value={stats.photos} icon={<Camera size={16} />} accent="#F47B20" loading={loading} />
            <Stat label="Social media consent" value={stats.consent} icon={<CheckCircle2 size={16} />} accent="#059669" loading={loading} />
          </section>

          {/* Tabs */}
          <section className="bg-white border-2 border-[#1A1A1A] rounded-md shadow-[5px_5px_0_#1A1A1A]">
            <div role="tablist" aria-label="Submission types" className="flex border-b-2 border-[#1A1A1A] overflow-x-auto">
              {TABS.map((t, i) => {
                const count = byType[t.id].length;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    role="tab"
                    id={`tab-${t.id}`}
                    aria-selected={active}
                    aria-controls="wrapped-panel"
                    onClick={() => setTab(t.id)}
                    className={`flex-1 min-w-max flex items-center justify-center gap-2 px-4 sm:px-6 py-4 text-sm sm:text-base font-semibold ${i > 0 ? "border-l-2 border-[#1A1A1A]" : ""} ${active ? "bg-[#1A1A1A] text-[#F5F0E8]" : "text-[#374151] hover:bg-[#F5F0E8]"}`}
                  >
                    <span className="eyebrow opacity-70">0{i + 1}</span>
                    <span className="sm:hidden">{t.short}</span>
                    <span className="hidden sm:inline">{t.label}</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-mono ${active ? "bg-[#F47B20] text-white" : "bg-[#EDE5D8] text-[#374151]"}`}>{count}</span>
                  </button>
                );
              })}
            </div>

            <div id="wrapped-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="p-4 sm:p-6 flex flex-col gap-5">
              {/* Filters */}
              <div className="flex flex-col lg:flex-row gap-3 lg:items-end">
                <label className="flex-1 flex flex-col gap-1">
                  <span className="eyebrow text-[#6B7280]">{tab === "ecj_memory" ? "Search name or memory" : "Search messages"}</span>
                  <span className="relative">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" aria-hidden="true" />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={tab === "ecj_memory" ? "e.g. rooftop, R.A." : "Search…"}
                      className="w-full pl-9 pr-3 py-2.5 rounded-md border-2 border-[#D9CDBA] bg-white text-[#1A1A1A]"
                    />
                  </span>
                </label>
                <div className="flex gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="eyebrow text-[#6B7280]">From</span>
                    <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="px-3 py-2.5 rounded-md border-2 border-[#D9CDBA] bg-white text-[#1A1A1A]" />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="eyebrow text-[#6B7280]">To</span>
                    <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="px-3 py-2.5 rounded-md border-2 border-[#D9CDBA] bg-white text-[#1A1A1A]" />
                  </label>
                </div>
                {tab === "ecj_memory" && (
                  <div className="flex gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="eyebrow text-[#6B7280]">Status</span>
                      <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="px-3 py-2.5 rounded-md border-2 border-[#D9CDBA] bg-white text-[#1A1A1A]">
                        <option value="all">All</option>
                        <option value="new">New</option>
                        <option value="selected">Selected</option>
                        <option value="published">Published</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="eyebrow text-[#6B7280]">Consent</span>
                      <select value={consentFilter} onChange={(e) => setConsentFilter(e.target.value as typeof consentFilter)} className="px-3 py-2.5 rounded-md border-2 border-[#D9CDBA] bg-white text-[#1A1A1A]">
                        <option value="all">All</option>
                        <option value="yes">Agreed</option>
                        <option value="no">Not agreed</option>
                      </select>
                    </label>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[#6B7280]">
                  Showing <strong className="text-[#1A1A1A]">{visible.length}</strong> of {byType[tab].length}
                  {filtersActive && (
                    <button type="button" onClick={resetFilters} className="ml-3 underline underline-offset-2 hover:text-[#D96A15]">
                      Clear filters
                    </button>
                  )}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={exportTab} disabled={!visible.length} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-white hover:bg-[#F5F0E8] disabled:opacity-50 text-sm font-semibold text-[#1A1A1A]">
                    <FileSpreadsheet size={16} aria-hidden="true" /> Export CSV
                  </button>
                  {tab === "ecj_memory" && (
                    <button type="button" onClick={exportContentPlan} disabled={busy === "plan" || !stats.consent} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-[#F47B20] hover:bg-[#D96A15] disabled:opacity-50 text-sm font-semibold text-white">
                      {busy === "plan" ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
                      Content plan + image links
                    </button>
                  )}
                </div>
              </div>

              {loading ? (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
                  {[0, 1, 2].map((i) => <div key={i} className="h-44 rounded-md bg-[#EDE5D8] animate-pulse" />)}
                </div>
              ) : visible.length === 0 ? (
                <EmptyState filtered={filtersActive && byType[tab].length > 0} tab={tab} onReset={resetFilters} />
              ) : tab === "ecj_memory" ? (
                <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {visible.map((r) => (
                    <MemoryCard
                      key={r.id}
                      row={r}
                      url={r.image_path ? photoUrls[r.image_path] : undefined}
                      busy={busy === r.id}
                      onOpen={() => setDetail(r)}
                      onStatus={(s) => setStatus(r, s)}
                    />
                  ))}
                </ul>
              ) : (
                <ul className="grid md:grid-cols-2 gap-4">
                  {visible.map((r) => (
                    <NoteCard key={r.id} row={r} onOpen={() => setDetail(r)} onDelete={() => setConfirmDelete(r)} />
                  ))}
                </ul>
              )}
            </div>
          </section>

          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            Privacy: submissions are never linked to member accounts. Anonymous messages show the day only (not the time), so they can&apos;t be matched to the named memory sent in the same form.
          </p>
        </div>
      </main>

      {detail && (
        <DetailDialog
          row={detail}
          url={detail.image_path ? photoUrls[detail.image_path] : undefined}
          busy={busy}
          onClose={() => setDetail(null)}
          onStatus={(s) => setStatus(detail, s)}
          onDownload={() => downloadPhoto(detail)}
          onDelete={() => setConfirmDelete(detail)}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          row={confirmDelete}
          busy={busy === confirmDelete.id}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => remove(confirmDelete)}
        />
      )}

      {toast && (
        <div role="status" className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] px-5 py-3 rounded-md border-2 border-[#1A1A1A] shadow-[3px_3px_0_#1A1A1A] text-sm font-semibold dialog-rise ${toast.kind === "ok" ? "bg-[#ECFDF5] text-[#065F46]" : "bg-[#FEF2F2] text-[#B91C1C]"}`}>
          {toast.text}
        </div>
      )}
    </Shell>
  );
}

/* ───────────────────────── Pieces ───────────────────────── */

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F5F0E8] wr-dots">
      <Navbar />
      {children}
    </div>
  );
}

function Stat({ label, value, icon, accent, loading }: { label: string; value: number; icon: React.ReactNode; accent: string; loading: boolean }) {
  return (
    <div className="relative bg-white border-2 border-[#1A1A1A] rounded-md p-4 overflow-hidden">
      <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: accent }} aria-hidden="true" />
      <p className="flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] mt-1" style={{ color: accent === "#1A1A1A" ? undefined : accent }}>
        {icon}
        <span className="text-[#6B7280]">{label}</span>
      </p>
      <p className="font-display font-extrabold text-4xl text-[#1A1A1A] mt-2 tabular-nums">{loading ? "–" : value}</p>
    </div>
  );
}

function toLocalInput(iso: string | null) {
  if (!iso) return "";
  // datetime-local in Jakarta time (WIB, UTC+7)
  const d = new Date(new Date(iso).getTime() + 7 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
}
function fromLocalInput(v: string) {
  return v ? new Date(v + ":00+07:00").toISOString() : null;
}

function CampaignPanel({
  campaign,
  open,
  saving,
  onSave,
}: {
  campaign: WrappedCampaign | null;
  open: boolean;
  saving: boolean;
  onSave: (patch: Partial<Pick<WrappedCampaign, "is_open" | "deadline" | "intro">>) => void;
}) {
  const [deadline, setDeadline] = useState(toLocalInput(campaign?.deadline ?? null));
  const [intro, setIntro] = useState(campaign?.intro ?? "");
  const [confirmClose, setConfirmClose] = useState(false);

  if (!campaign) return null;
  const pastDeadline = !!campaign.deadline && new Date() >= new Date(campaign.deadline);
  const dirty = deadline !== toLocalInput(campaign.deadline) || intro !== (campaign.intro ?? "");

  return (
    <section aria-label="Campaign settings" className="bg-[#FFFBEA] border-2 border-[#1A1A1A] rounded-md p-5 sm:p-6 grid lg:grid-cols-12 gap-6">
      <div className="lg:col-span-4 flex flex-col gap-3">
        <p className="eyebrow text-[#6B7280]">{campaign.name}</p>
        <div className="flex items-center gap-3">
          <span className={`wr-stamp text-sm ${open ? "text-[#059669]" : "text-[#B91C1C]"}`}>{open ? "Open" : "Closed"}</span>
          {campaign.is_open && pastDeadline && <span className="text-sm text-[#B91C1C]">Deadline has passed</span>}
        </div>
        <p className="text-sm text-[#4B5563] leading-relaxed">
          {open
            ? "Members can submit at /2026-wrapped."
            : "The public page shows the “time capsule is now closed” message. All submissions stay here."}
        </p>
        {campaign.is_open ? (
          confirmClose ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={saving} onClick={() => { onSave({ is_open: false }); setConfirmClose(false); }} className="px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold">
                Yes, close submissions
              </button>
              <button type="button" onClick={() => setConfirmClose(false)} className="px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-white text-sm font-semibold">
                Cancel
              </button>
            </div>
          ) : (
            <button type="button" disabled={saving} onClick={() => setConfirmClose(true)} className="self-start px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-white hover:bg-[#FEF2F2] text-sm font-semibold text-[#B91C1C]">
              Close submissions
            </button>
          )
        ) : (
          <button type="button" disabled={saving} onClick={() => onSave({ is_open: true })} className="self-start px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold">
            Reopen submissions
          </button>
        )}
      </div>

      <form
        className="lg:col-span-8 grid sm:grid-cols-2 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ deadline: fromLocalInput(deadline), intro: intro.trim() || null });
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="eyebrow text-[#6B7280]">Deadline (WIB, optional)</span>
          <input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="px-3 py-2.5 rounded-md border-2 border-[#D9CDBA] bg-white text-[#1A1A1A]" />
          <span className="text-xs text-[#6B7280]">Submissions close automatically at this time. Leave empty for no deadline.</span>
        </label>
        <label className="flex flex-col gap-1 sm:row-span-2">
          <span className="eyebrow text-[#6B7280]">Introduction on the public page</span>
          <textarea value={intro} onChange={(e) => setIntro(e.target.value)} rows={4} maxLength={400} className="px-3 py-2.5 rounded-md border-2 border-[#D9CDBA] bg-white text-[#1A1A1A] text-sm resize-y" />
        </label>
        <div className="flex items-end gap-2">
          <button type="submit" disabled={saving || !dirty} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-[#1A1A1A] text-white disabled:opacity-40 text-sm font-semibold">
            {saving && <Loader2 size={15} className="animate-spin" aria-hidden="true" />} Save settings
          </button>
          {deadline && (
            <button type="button" onClick={() => setDeadline("")} className="px-3 py-2.5 text-sm text-[#6B7280] underline underline-offset-2">
              Remove deadline
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

function NoteCard({ row, onOpen, onDelete }: { row: WrappedSubmission; onOpen: () => void; onDelete: () => void }) {
  return (
    <li className="relative flex flex-col gap-4 bg-[#FFFDF8] border-2 border-[#1A1A1A] rounded-md p-5">
      <span className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#3B7DD8]" aria-hidden="true" />
      <p className="text-[15px] leading-relaxed text-[#1A1A1A] whitespace-pre-line line-clamp-6">{row.content}</p>
      <div className="mt-auto flex items-center justify-between gap-3 pt-3 border-t border-dashed border-[#D9CDBA]">
        <p className="eyebrow text-[#6B7280]">
          {formatWrappedDate(row.created_at)} · #{shortId(row.id)}
        </p>
        <div className="flex gap-1">
          <button type="button" onClick={onOpen} className="p-2 rounded-md hover:bg-[#F5F0E8] text-[#374151]" aria-label="View full message" title="View full message">
            <Maximize2 size={16} />
          </button>
          <button type="button" onClick={onDelete} className="p-2 rounded-md hover:bg-[#FEF2F2] text-[#B91C1C]" aria-label="Delete message" title="Delete">
            <Trash2 size={16} />
          </button>
        </div>
      </div>
    </li>
  );
}

function StatusSelect({ row, busy, onStatus, compact = false }: { row: WrappedSubmission; busy: boolean; onStatus: (s: PublicationStatus) => void; compact?: boolean }) {
  const consent = !!row.social_media_consent;
  return (
    <label className={`flex items-center gap-2 ${compact ? "" : "flex-col items-stretch"}`}>
      <span className={compact ? "sr-only" : "eyebrow text-[#6B7280]"}>Social media status</span>
      <select
        value={row.publication_status || "new"}
        disabled={busy}
        onChange={(e) => onStatus(e.target.value as PublicationStatus)}
        className="w-full px-2.5 py-2 rounded-md border-2 border-[#D9CDBA] bg-white text-sm text-[#1A1A1A] disabled:opacity-60"
      >
        <option value="new">New</option>
        <option value="selected" disabled={!consent}>Selected for Social Media{consent ? "" : " (no consent)"}</option>
        <option value="published" disabled={!consent}>Published{consent ? "" : " (no consent)"}</option>
      </select>
    </label>
  );
}

const STATUS_STYLE: Record<PublicationStatus, string> = {
  new: "bg-[#EDE5D8] text-[#374151]",
  selected: "bg-[#EBF3FD] text-[#2D5FA8]",
  published: "bg-[#ECFDF5] text-[#047857]",
};

function MemoryCard({
  row,
  url,
  busy,
  onOpen,
  onStatus,
}: {
  row: WrappedSubmission;
  url?: string;
  busy: boolean;
  onOpen: () => void;
  onStatus: (s: PublicationStatus) => void;
}) {
  const status = row.publication_status || "new";
  return (
    <li className="wr-polaroid flex flex-col !pb-4 gap-3 rounded-sm">
      <button type="button" onClick={onOpen} className="relative block aspect-[4/3] overflow-hidden text-left group" aria-label={`Open memory from ${row.contributor_name}`}>
        {row.image_path ? (
          url ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket
            <img src={url} alt={`Photo shared with ${row.contributor_name}'s memory`} className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500" loading="lazy" />
          ) : (
            <span className="w-full h-full flex items-center justify-center bg-[#EDE5D8]"><Loader2 size={22} className="animate-spin text-[#9CA3AF]" aria-hidden="true" /></span>
          )
        ) : (
          <NoPhotoArt row={row} />
        )}
        <span className={`absolute top-2 left-2 px-2 py-1 rounded text-[11px] font-semibold ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>
        {row.image_path && <span className="absolute top-2 right-2 p-1.5 rounded bg-white/90 text-[#1A1A1A]"><ImageIcon size={13} aria-hidden="true" /></span>}
      </button>
      <div className="flex flex-col gap-2 px-1">
        <p className="font-hand text-2xl leading-none text-[#1A1A1A]">— {row.contributor_name}</p>
        <p className="text-[14px] leading-relaxed text-[#374151] line-clamp-3 whitespace-pre-line">{row.content}</p>
        <p className="eyebrow text-[#9CA3AF] text-[0.7rem]">{formatWrappedDate(row.created_at, true)} · #{shortId(row.id)}</p>
        <p className={`text-xs font-semibold ${row.social_media_consent ? "text-[#047857]" : "text-[#B91C1C]"}`}>
          {row.social_media_consent ? "✓ Agreed to social media" : "✕ No social media consent"}
        </p>
        <StatusSelect row={row} busy={busy} onStatus={onStatus} compact />
      </div>
    </li>
  );
}

/** Card art for memories without a photo: a lined note with a big quote mark. */
function NoPhotoArt({ row }: { row: WrappedSubmission }) {
  const initials = (row.contributor_name || "?")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();
  return (
    <span className="w-full h-full flex flex-col justify-between p-4 wr-lined !resize-none !pl-12 !py-3 border border-[#EDE5D8]">
      <span className="font-display font-extrabold text-6xl leading-[0.6] text-[#F47B20]" aria-hidden="true">“</span>
      <span className="font-hand text-[22px] leading-[32px] text-[#374151] line-clamp-2">{row.content}</span>
      <span className="self-end wr-stamp text-[#2D5FA8] bg-white/70">{initials}</span>
    </span>
  );
}

function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [onClose]);
  return ref;
}

function DetailDialog({
  row,
  url,
  busy,
  onClose,
  onStatus,
  onDownload,
  onDelete,
}: {
  row: WrappedSubmission;
  url?: string;
  busy: string | null;
  onClose: () => void;
  onStatus: (s: PublicationStatus) => void;
  onDownload: () => void;
  onDelete: () => void;
}) {
  const ref = useDialog(onClose);
  const memory = row.submission_type === "ecj_memory";
  const title = memory ? `Memory from ${row.contributor_name}` : row.submission_type === "future_self_wish" ? "Note to future self" : "Wish for ECJ";

  return (
    <div className="fixed inset-0 z-[60] bg-[#1A1A1A]/60 flex items-end sm:items-center justify-center p-0 sm:p-6" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wr-detail-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="dialog-rise outline-none w-full sm:max-w-4xl max-h-[92vh] overflow-y-auto bg-white border-2 border-[#1A1A1A] rounded-t-xl sm:rounded-md shadow-[6px_6px_0_#1A1A1A]"
      >
        <div className="sticky top-0 bg-white border-b-2 border-[#1A1A1A] px-5 py-3 flex items-center justify-between gap-3 z-10">
          <div>
            <p className="eyebrow text-[#6B7280]">#{shortId(row.id)} · {formatWrappedDate(row.created_at, memory)}</p>
            <h2 id="wr-detail-title" className="font-display font-bold text-xl text-[#1A1A1A]">{title}</h2>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-md hover:bg-[#F5F0E8]" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className={`p-5 sm:p-6 grid gap-6 ${memory && row.image_path ? "md:grid-cols-2" : ""}`}>
          {memory && row.image_path && (
            <div className="flex flex-col gap-3">
              {url ? (
                <a href={url} target="_blank" rel="noreferrer" className="block wr-polaroid !pb-2.5" title="Open full size">
                  {/* eslint-disable-next-line @next/next/no-img-element -- signed URL */}
                  <img src={url} alt={`Photo shared with ${row.contributor_name}'s memory`} className="w-full max-h-[60vh] object-contain bg-[#F5F0E8]" />
                </a>
              ) : (
                <div className="aspect-square bg-[#EDE5D8] flex items-center justify-center"><Loader2 className="animate-spin" /></div>
              )}
              <button type="button" onClick={onDownload} disabled={busy === row.id + "-dl"} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-white hover:bg-[#F5F0E8] text-sm font-semibold">
                {busy === row.id + "-dl" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Download photo
              </button>
            </div>
          )}

          <div className="flex flex-col gap-5">
            <p className="text-[16px] leading-relaxed text-[#1A1A1A] whitespace-pre-line">{row.content}</p>
            {memory ? (
              <div className="flex flex-col gap-4 pt-4 border-t-2 border-dashed border-[#D9CDBA]">
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  <dt className="eyebrow text-[#6B7280] pt-0.5">Credit as</dt>
                  <dd className="font-semibold text-[#1A1A1A]">{row.contributor_name}</dd>
                  <dt className="eyebrow text-[#6B7280] pt-0.5">Consent</dt>
                  <dd className={row.social_media_consent ? "text-[#047857] font-semibold" : "text-[#B91C1C] font-semibold"}>
                    {row.social_media_consent ? "Agreed to social media" : "Not agreed: keep it in the capsule only"}
                  </dd>
                  <dt className="eyebrow text-[#6B7280] pt-0.5">Photo</dt>
                  <dd className="text-[#1A1A1A]">{row.image_path ? "Yes" : "No photo"}</dd>
                </dl>
                <StatusSelect row={row} busy={busy === row.id} onStatus={onStatus} />
              </div>
            ) : (
              <p className="text-sm text-[#6B7280] pt-4 border-t-2 border-dashed border-[#D9CDBA] flex items-center gap-2">
                <Lock size={14} aria-hidden="true" /> Anonymous. Not linked to any account.
              </p>
            )}
            <button type="button" onClick={onDelete} className="self-start inline-flex items-center gap-2 px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-white hover:bg-[#FEF2F2] text-sm font-semibold text-[#B91C1C]">
              <Trash2 size={16} /> Delete submission
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ConfirmDialog({ row, busy, onCancel, onConfirm }: { row: WrappedSubmission; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const ref = useDialog(onCancel);
  return (
    <div className="fixed inset-0 z-[65] bg-[#1A1A1A]/60 flex items-center justify-center p-4" onClick={onCancel}>
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="wr-del-title"
        aria-describedby="wr-del-desc"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="dialog-rise outline-none w-full max-w-md bg-white border-2 border-[#1A1A1A] rounded-md p-6 shadow-[6px_6px_0_#1A1A1A]"
      >
        <h2 id="wr-del-title" className="font-display font-bold text-xl text-[#1A1A1A] mb-2">Delete this submission?</h2>
        <p id="wr-del-desc" className="text-[15px] text-[#4B5563] mb-3">
          This permanently removes it{row.image_path ? " and its photo" : ""}. It can&apos;t be undone.
        </p>
        <blockquote className="text-sm text-[#374151] bg-[#F5F0E8] rounded-md p-3 line-clamp-3 mb-5 whitespace-pre-line">{row.content}</blockquote>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-white text-sm font-semibold">
            Keep it
          </button>
          <button type="button" onClick={onConfirm} disabled={busy} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold disabled:opacity-60">
            {busy && <Loader2 size={15} className="animate-spin" />} Delete permanently
          </button>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ filtered, tab, onReset }: { filtered: boolean; tab: Tab; onReset: () => void }) {
  const copy: Record<Tab, string> = {
    future_self_wish: "No notes to future selves yet.",
    ecj_wish: "No wishes for ECJ yet.",
    ecj_memory: "No memories in the capsule yet.",
  };
  return (
    <div className="flex flex-col items-center text-center gap-3 py-14 px-4 border-2 border-dashed border-[#D9CDBA] rounded-md bg-[#FFFDF8]">
      <span className="font-hand text-4xl text-[#F47B20]">{filtered ? "hmm…" : "still empty ✦"}</span>
      <p className="text-[#4B5563]">{filtered ? "Nothing matches these filters." : copy[tab]}</p>
      {filtered ? (
        <button type="button" onClick={onReset} className="text-sm font-semibold underline underline-offset-2 hover:text-[#D96A15]">
          Clear filters
        </button>
      ) : (
        <p className="text-sm text-[#9CA3AF]">Share the link: /2026-wrapped</p>
      )}
    </div>
  );
}
