// src/features/father/components/ChildrenDirectory.tsx
"use client";

import {
  AlertTriangle,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  GraduationCap,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  User,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { StudentRecord } from "@/shared/types";
import { academicProgressFromEntry } from "@/shared/utils/calendar/ethiopianCalendar";
import { cn } from "@/shared/utils/utils";

type QuickAction = "message" | "call" | "appointment";

interface NoticeState {
  kind: "unclaimed" | "suspended" | "noChannel";
  child: StudentRecord;
}

/** Compute a student's current year label for display. Legacy records without
 *  entryYear fall back to the stored academicYear value if present. */
function getAcademicProgress(child: StudentRecord & { entryYear?: number; programDuration?: number; gender?: string }) {
  const entryYear = child.entryYear ?? (child as any).entryYear;
  const programDuration = child.programDuration ?? (child as any).programDuration ?? 4;
  const gender: "MALE" | "FEMALE" = child.gender === "FEMALE" ? "FEMALE" : "MALE";

  if (entryYear) {
    return academicProgressFromEntry(entryYear, programDuration, gender);
  }

  // Legacy fallback — no entryYear stored, use academicYear number
  const yr: number = child.academicYear ?? 0;
  const isGraduated = yr >= programDuration;
  const gradLabel = gender === "FEMALE" ? "ትምህርቷን ጨርሳለች ✓" : "ትምህርቱን ጨርሷል ✓";

  return {
    graduated: isGraduated,
    onBreak: false,
    label: isGraduated ? gradLabel : yr ? `${yr}ኛ ዓመት` : "?",
    academicYear: yr,
    semester: 1 as const,
  };
}

/**
 * Resolves the DIRECT channel between the signed-in Father and a claimed
 * child, creating it on demand via the idempotent repair endpoint.
 * Returns null when no channel can exist (unclaimed) or none found.
 */
async function resolveDirectChannel(childUid: string): Promise<string | null> {
  try {
    const find = async () => {
      const res = await fetch("/api/message/conversation", { cache: "no-store" });
      if (!res.ok) return null;
      const convs = await res.json().catch(() => []);
      if (!Array.isArray(convs)) return null;
      const match = convs.find(
        (c: any) => c.role === "DIRECT" && c.members?.some((m: any) => m.userId === childUid)
      );
      return match?.id || null;
    };

    let channelId = await find();
    if (channelId) return channelId;

    // Channel not provisioned yet — repair and re-query once.
    await fetch("/api/message/repair-channels", { method: "POST" }).catch(() => {});
    channelId = await find();
    return channelId;
  } catch {
    return null;
  }
}

export function ChildrenDirectory({
  data,
  onRegisterClick,
  onChanged,
}: {
  data: StudentRecord[];
  onRegisterClick?: () => void;
  /** Called after suspend/unsuspend/delete so the list refreshes. */
  onChanged?: () => void;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [busyChild, setBusyChild] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<QuickAction | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<StudentRecord | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [filters, setFilters] = useState({
    gender: "ALL",
    status: "ALL",
    graduated: "ALL", // "ALL" | "ACTIVE" | "GRADUATED"
  });

  const activeCount = useMemo(
    () => data.filter((child) => child.accountClaimed).length,
    [data]
  );
  const pendingCount = data.length - activeCount;

  const graduatedCount = useMemo(
    () =>
      data.filter((child) => {
        const p = getAcademicProgress(child as any);
        return p.graduated;
      }).length,
    [data]
  );

  const filteredChildren = useMemo(() => {
    return data
      .filter((child) => {
        const searchTerm = search.toLowerCase();
        const matchesSearch =
          (child.secularName || "").toLowerCase().includes(searchTerm) ||
          (child.fullName || "").toLowerCase().includes(searchTerm) ||
          (child.christianName || "").toLowerCase().includes(searchTerm) ||
          (child.eotcUid || "").toLowerCase().includes(searchTerm);

        const matchesGender =
          filters.gender === "ALL" || child.gender === filters.gender;
        const matchesStatus =
          filters.status === "ALL" ||
          (filters.status === "ACTIVE"
            ? child.accountClaimed
            : !child.accountClaimed);

        // Graduation filter — computed on the fly
        let matchesGraduated = true;
        if (filters.graduated !== "ALL") {
          const p = getAcademicProgress(child as any);
          matchesGraduated =
            filters.graduated === "GRADUATED" ? p.graduated : !p.graduated;
        }

        return matchesSearch && matchesGender && matchesStatus && matchesGraduated;
      })
      .sort((a, b) => {
        const nameA = (a.secularName || a.fullName).toLowerCase();
        const nameB = (b.secularName || b.fullName).toLowerCase();
        return nameA.localeCompare(nameB, "am");
      });
  }, [data, search, filters]);

  const handleCopy = (e: React.MouseEvent, id?: string) => {
    if (!id) return;
    e.preventDefault();
    e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // ─────────────────────────────────────────────
  // QUICK ACTIONS (message / call / appointment)
  // Unclaimed children have no live account: no channel, no session, nothing
  // to message, call, or book. The Father must be told clearly, mirroring
  // the mobile behaviour.
  // ─────────────────────────────────────────────
  const handleQuickAction = useCallback(
    async (child: StudentRecord, action: QuickAction) => {
      const isClaimed = Boolean(child.accountClaimed && child.uid);
      const isSuspended = Boolean((child as any).suspended);

      if (!isClaimed) {
        setNotice({ kind: "unclaimed", child });
        return;
      }
      if (isSuspended) {
        setNotice({ kind: "suspended", child });
        return;
      }

      if (action === "message") {
        router.push("/messages");
        return;
      }
      if (action === "appointment") {
        router.push("/appointments");
        return;
      }

      // Call — needs a real DIRECT channel id, not the child key
      setActionBusy("call");
      try {
        const channelId = await resolveDirectChannel(child.uid!);
        if (!channelId) {
          setNotice({ kind: "noChannel", child });
          return;
        }
        router.push(`/call/${channelId}`);
      } finally {
        setActionBusy(null);
      }
    },
    [router]
  );

  // ─────────────────────────────────────────────
  // SUSPEND / UNSUSPEND
  // ─────────────────────────────────────────────
  const handleToggleSuspend = useCallback(
    async (child: StudentRecord) => {
      const isSuspended = Boolean((child as any).suspended);
      setBusyChild(child.eotcUid ?? null);
      try {
        const res = await fetch(`/api/father/children/${child.eotcUid}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ suspended: !isSuspended }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFeedback(json.error || "እርምጃው አልተሳካም።");
          return;
        }
        setFeedback(json.message || (isSuspended ? "ልጁ ተከፍቷል።" : "ልጁ ታግዟል።"));
        onChanged?.();
      } catch {
        setFeedback("ኔትወርክ ስህተት። እንደገና ይሞክሩ።");
      } finally {
        setBusyChild(null);
      }
    },
    [onChanged]
  );

  // ─────────────────────────────────────────────
  // DELETE (unclaimed records only)
  // ─────────────────────────────────────────────
  const handleDelete = useCallback(
    async (child: StudentRecord) => {
      setBusyChild(child.eotcUid ?? null);
      try {
        const res = await fetch(`/api/father/children/${child.eotcUid}`, {
          method: "DELETE",
          credentials: "include",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFeedback(json.error || "መሰረዙ አልተሳካም።");
          return;
        }
        setFeedback(json.message || "ልጁ ተሰርዟል።");
        setConfirmDelete(null);
        onChanged?.();
      } catch {
        setFeedback("ኔትወርክ ስህተት። እንደገና ይሞክሩ።");
      } finally {
        setBusyChild(null);
      }
    },
    [onChanged]
  );

  // Auto-hide feedback
  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(t);
  }, [feedback]);

  return (
    <div className="space-y-6 md:space-y-8">
      {/* Top Banner with Register Button */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-2">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            መንጋዬ
          </h2>
          <p className="text-[10px] sm:text-xs font-bold text-amber-600 uppercase tracking-widest font-ethiopic">
            የንስሐ ልጆች ዝርዝር (Flock Directory)
          </p>
        </div>

        {onRegisterClick ? (
          <button
            onClick={onRegisterClick}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-amber-600 text-amber-400 hover:text-white text-xs font-black transition-all shadow-sm active:scale-95">
            <Plus size={15} />
            <span>አዲስ መዝግብ</span>
          </button>
        ) : (
          <Link
            href="/father?tab=register"
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-amber-600 text-amber-400 hover:text-white text-xs font-black transition-all shadow-sm active:scale-95">
            <Plus size={15} />
            <span>አዲስ መዝግብ</span>
          </Link>
        )}
      </div>

      {/* Stats Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
          <span className="text-[9px] sm:text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            ጠቅላላ ልጆች
          </span>
          <span className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
            {data.length}
          </span>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-[9px] sm:text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              የጸኑ (Active)
            </span>
          </div>
          <span className="text-xl sm:text-2xl font-black text-emerald-600 mt-1">
            {activeCount}
          </span>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <span className="text-[9px] sm:text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              በመጠባበቅ ላይ
            </span>
          </div>
          <span className="text-xl sm:text-2xl font-black text-amber-600 mt-1">
            {pendingCount}
          </span>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-indigo-500" />
            <span className="text-[9px] sm:text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              ምሩቃን 🎓
            </span>
          </div>
          <span className="text-xl sm:text-2xl font-black text-indigo-600 mt-1">
            {graduatedCount}
          </span>
        </div>
      </div>

      {/* Search & Filter Bar - Mobile First (Stacked on <320px) */}
      <div className="flex flex-col gap-3 bg-white p-3 sm:p-4 rounded-[1.5rem] sm:rounded-[2rem] border border-slate-100 shadow-sm">
        <div className="relative w-full">
          <Search
            className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
            size={16}
          />
          <input
            type="text"
            placeholder="በስም ወይም በመለያ ይፈልጉ..."
            className="w-full pl-11 pr-4 py-3 bg-slate-50 border-none rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-amber-200 outline-none font-ethiopic"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Filters - Horizontal scrollable on tiny screens */}
        <div className="flex flex-wrap items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <select
            title="filter by gender"
            className="flex-1 min-w-[100px] bg-slate-50 border-none rounded-lg text-[10px] font-black px-3 py-2.5 outline-none font-ethiopic cursor-pointer"
            value={filters.gender}
            onChange={(e) =>
              setFilters({ ...filters, gender: e.target.value })
            }>
            <option value="ALL">ጾታ: ሁሉም</option>
            <option value="MALE">ወንድ</option>
            <option value="FEMALE">ሴት</option>
          </select>

          <select
            title="filter by graduation status"
            className="flex-1 min-w-[100px] bg-slate-50 border-none rounded-lg text-[10px] font-black px-3 py-2.5 outline-none font-ethiopic cursor-pointer"
            value={filters.graduated}
            onChange={(e) => setFilters({ ...filters, graduated: e.target.value })}>
            <option value="ALL">ደረጃ: ሁሉም</option>
            <option value="ACTIVE">በትምህርት ላይ</option>
            <option value="GRADUATED">ምሩቃን 🎓</option>
          </select>

          <select
            title="filter by status"
            className="flex-1 min-w-[100px] bg-slate-50 border-none rounded-lg text-[10px] font-black px-3 py-2.5 outline-none font-ethiopic cursor-pointer"
            value={filters.status}
            onChange={(e) =>
              setFilters({ ...filters, status: e.target.value })
            }>
            <option value="ALL">ሁኔታ: ሁሉም</option>
            <option value="ACTIVE">የጸና (Active)</option>
            <option value="PENDING">በመጠባበቅ ላይ (Pending)</option>
          </select>
        </div>
      </div>

      <p className="px-2 text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">
        በአጠቃላይ {filteredChildren.length} መንፈሳዊ ልጆች ተገኝተዋል
      </p>

      {/* Results Grid - Optimized for <320px */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {filteredChildren.map((child: any) => {
          const progress = getAcademicProgress(child);
          const childKey = child.eotcUid || child.uid;
          const isClaimed = Boolean(child.accountClaimed);

          return (
            <div
              key={childKey}
              className="group bg-white border border-slate-100 rounded-[2rem] p-5 sm:p-6 hover:shadow-xl transition-all flex flex-col justify-between">
              <div>
                {/* Header: Photo + Status Pill */}
                <div className="flex items-start justify-between mb-4">
                  <Link
                    href={`/father/children/${child.eotcUid}`}
                    className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl bg-slate-50 overflow-hidden ring-1 ring-slate-100 shrink-0 block">
                    {child.photoUrl ? (
                      <img
                        src={child.photoUrl}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-full h-full p-3 text-slate-300" />
                    )}
                  </Link>

                  <div className="flex items-center gap-1.5">
                    {child.spiritualTitle && (
                      <span className="px-2 py-0.5 rounded-full text-[8px] font-black bg-amber-50 text-amber-700 border border-amber-200">
                        {child.spiritualTitle}
                      </span>
                    )}
                    {(child as any).suspended ? (
                      <span className="px-2 py-1 rounded-full text-[7px] sm:text-[8px] font-black uppercase tracking-tighter flex items-center gap-1 bg-orange-50 text-orange-600 border border-orange-200">
                        <Ban size={10} />
                        ታግዟል
                      </span>
                    ) : (
                      <span
                        className={cn(
                          "px-2 py-1 rounded-full text-[7px] sm:text-[8px] font-black uppercase tracking-tighter flex items-center gap-1",
                          isClaimed
                            ? "bg-emerald-50 text-emerald-600"
                            : "bg-amber-50 text-amber-600"
                        )}>
                        {isClaimed ? (
                          <CheckCircle2 size={10} />
                        ) : (
                          <Clock size={10} />
                        )}
                        {isClaimed ? "ACTIVE" : "PENDING"}
                      </span>
                    )}
                  </div>
                </div>

                {/* Identity & Academic Info */}
                <Link
                  href={`/father/children/${child.eotcUid}`}
                  className="space-y-1 block group-hover:text-amber-700 transition-colors">
                  <h3 className="text-xs sm:text-sm font-black text-slate-800 line-clamp-1 group-hover:text-amber-700">
                    {child.secularName || child.fullName}
                  </h3>
                  <p className="text-[11px] sm:text-xs font-bold text-amber-600 font-ethiopic">
                    {child.christianName || "የክርስትና ስም አልተገለጸም"}
                  </p>

                  <div className="flex flex-col gap-1.5 mt-2.5">
                    {child.university && (
                      <span className="text-[9px] font-bold text-slate-500 flex items-center gap-1 truncate">
                        <GraduationCap size={11} className="shrink-0" />
                        <span className="truncate">
                          {child.department ? `${child.department} • ` : ""}
                          {child.university}
                        </span>
                      </span>
                    )}

                    {(child.city || child.region) && (
                      <span className="text-[9px] font-bold text-slate-400 flex items-center gap-1 truncate">
                        <MapPin size={10} className="shrink-0 text-slate-400" />
                        <span className="truncate">{child.city || child.region}</span>
                      </span>
                    )}

                    <span
                      className={cn(
                        "text-[9px] font-black self-start px-2 py-0.5 rounded uppercase tracking-tighter mt-0.5",
                        progress.graduated
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-amber-50 text-amber-700"
                      )}>
                      {progress.graduated ? `🎓 ${progress.label}` : `📚 ${progress.label}`}
                    </span>
                  </div>
                </Link>
              </div>

              {/* Bottom Actions: EOTC UID Copy & Quick Communication */}
              <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                <button
                  type="button"
                  onClick={(e) => handleCopy(e, child.eotcUid)}
                  className="w-full bg-slate-900 text-white p-2.5 rounded-xl flex items-center justify-between hover:bg-slate-800 active:bg-slate-700 transition-colors">
                  <span className="text-[9px] font-mono text-amber-400">
                    {copiedId === child.eotcUid
                      ? "ተቀድቷል ✞"
                      : child.eotcUid || "መለያ የለም"}
                  </span>
                  <Copy
                    size={12}
                    className={copiedId === child.eotcUid ? "hidden" : "block text-amber-400/80"}
                  />
                </button>

                {/* Quick Action Bar (Message, Video Call, Appointment)
                    Unclaimed / suspended children are guarded — the Father
                    gets a clear notice instead of a dead link. */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleQuickAction(child, "message")}
                    disabled={actionBusy === "call"}
                    title="ቀጥታ መልዕክት"
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 text-[10px] font-bold transition-colors disabled:opacity-50">
                    <MessageSquare size={11} />
                    <span>መልዕክት</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQuickAction(child, "call")}
                    disabled={actionBusy === "call" && busyChild === childKey}
                    title="ቪዲዮ ጥሪ"
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-[10px] font-bold transition-colors disabled:opacity-50">
                    {actionBusy === "call" && busyChild === childKey ? (
                      <Loader2 size={11} className="animate-spin" />
                    ) : (
                      <Video size={11} />
                    )}
                    <span>ጥሪ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQuickAction(child, "appointment")}
                    title="ቀጠሮ"
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 text-[10px] font-bold transition-colors disabled:opacity-50">
                    <Calendar size={11} />
                    <span>ቀጠሮ</span>
                  </button>
                </div>

                {/* Suspend / Delete row — Father's pastoral controls */}
                <div className="flex items-center gap-1.5">
                  {(child as any).suspended ? (
                    <button
                      type="button"
                      onClick={() => handleToggleSuspend(child)}
                      disabled={busyChild === childKey}
                      className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10px] font-bold transition-colors disabled:opacity-50">
                      {busyChild === childKey ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <RotateCcw size={11} />
                      )}
                      <span>ክፈት</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleSuspend(child)}
                      disabled={busyChild === childKey || !isClaimed}
                      title={
                        !isClaimed
                          ? "ልጁ መለያውን አላረጋገጠም — ማግዝ አይቻልም"
                          : "ልጁን አግዝ — ቀጠሮ፣ መልዕክት እና ጥሪ ይታገዳሉ"
                      }
                      className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-100 text-[10px] font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                      {busyChild === childKey ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <Ban size={11} />
                      )}
                      <span>አግዝ</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setConfirmDelete(child)}
                    disabled={busyChild === childKey || isClaimed}
                    title={
                      isClaimed
                        ? "የተረጋገጠ ልጅ መሰረዝ አይቻልም — ማግዝ ብቻ"
                        : "ይህን ያልተረጋገጠ መዝገብ ሰርዝ (ድርቀት/ተደጋጋሚ)"
                    }
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 text-[10px] font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                    <Trash2 size={11} />
                    <span>ሰርዝ</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── FEEDBACK TOAST ── */}
      {feedback && (
        <div className="fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-[9999] px-6 py-3 rounded-2xl bg-slate-900 text-white text-xs font-black shadow-2xl animate-in fade-in slide-in-from-bottom-3 duration-300">
          {feedback}
        </div>
      )}

      {/* ── UNCLAIMED / SUSPENDED / NO-CHANNEL NOTICE ──
          Web mirror of the mobile showUnclaimedAccountNotice. */}
      {notice && (() => {
        const childName =
          notice.child.secularName || notice.child.fullName || "ልጁ";
        const isUnclaimed = notice.kind === "unclaimed";
        const isSuspended = notice.kind === "suspended";
        return (
          <div
            className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setNotice(null)}
          >
            <div className="absolute inset-0 bg-black/50" />
            <div
              className="relative w-full sm:max-w-sm bg-white rounded-t-[2rem] sm:rounded-[2rem] p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="absolute top-3 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-slate-200 sm:hidden" />

              <div className="flex items-start gap-3 pt-2">
                <div
                  className={cn(
                    "p-2.5 rounded-xl shrink-0",
                    isSuspended
                      ? "bg-orange-50 text-orange-600"
                      : "bg-amber-50 text-amber-600"
                  )}
                >
                  {isSuspended ? <Ban size={20} /> : <Clock size={20} />}
                </div>
                <div className="min-w-0">
                  <h3 className="font-black text-slate-900 text-sm">
                    {isSuspended
                      ? "ልጁ ታግዟል"
                      : "መለያው ገና አልተረጋገጠም (PENDING)"}
                  </h3>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    {isSuspended
                      ? `${childName} በእርስዎ ታግዟል። ቀጠሮ፣ ቀጥታ መልዕክት እና ቪዲዮ ጥሪ ታግዟል። ለመቀጠል «ክፈት» ይጫኑ።`
                      : isUnclaimed
                      ? `${childName} እስካሁን የቃል ኪዳን መለያ ቁጥሩን (${notice.child.eotcUid}) ተጠቅሞ መለያውን አላረጋገጠም። የቪዲዮ ጥሪ፣ ቀጥታ መልዕክት እና ቀጠሮ የሚቻለው ልጁ መለያውን ሲያረጋግጥ (Claim ሲያደርግ) ብቻ ነው።\n\nእባክዎ መለያ ቁጥሩን ለልጁ በማጋራት እንዲገባ ያድርጉ።`
                      : `${childName} ጋር ቀጥታ የቪዲዮ ጥሪ ክፍል አልተገኘም። መልዕክት በመላክ ላይ ተከፍቷል — እንደገና ይሞክሩ።`}
                  </p>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                {isUnclaimed && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(notice.child.eotcUid || "");
                      setCopiedId(notice.child.eotcUid ?? null);
                    }}
                    className="w-full sm:w-auto px-4 py-3 rounded-2xl text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors flex items-center justify-center gap-2"
                  >
                    <Copy size={14} />
                    {copiedId === notice.child.eotcUid
                      ? "ተቀድቷል ✓"
                      : "የቃል ኪዳን ቁጥር ቅዳ"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="w-full sm:w-auto px-5 py-3 rounded-2xl text-sm font-black text-white bg-slate-900 hover:bg-slate-800 transition-colors"
                >
                  እሺ
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── DELETE CONFIRMATION (unclaimed records only) ── */}
      {confirmDelete && (() => {
        const childName =
          confirmDelete.secularName || confirmDelete.fullName || "ልጁ";
        return (
          <div
            className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setConfirmDelete(null)}
          >
            <div className="absolute inset-0 bg-black/50" />
            <div
              className="relative w-full sm:max-w-sm bg-white rounded-t-[2rem] sm:rounded-[2rem] p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="absolute top-3 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-slate-200 sm:hidden" />

              <div className="flex items-start gap-3 pt-2">
                <div className="p-2.5 rounded-xl bg-red-50 text-red-600 shrink-0">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-sm">
                    {childName}ን ከመዝገቡ ሰርዝ?
                  </h3>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    ይህ ያልተረጋገጠ መዝገብ ነው (ተደጋጋሚ ወይም ስህተት)። መሰረዙ እንደገና መመለስ አይቻልም። የቃል ኪዳን ቁጥሩ ({confirmDelete.eotcUid}) ከሥርዓቱ ይጠፋል።
                  </p>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(null)}
                  className="w-full sm:w-auto px-5 py-3 rounded-2xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  ተመለስ
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(confirmDelete)}
                  disabled={busyChild === confirmDelete.eotcUid}
                  className="w-full sm:w-auto px-5 py-3 rounded-2xl text-sm font-black text-white bg-red-700 hover:bg-red-800 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {busyChild === confirmDelete.eotcUid ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Trash2 size={14} />
                  )}
                  አዎ፣ ሰርዝ
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
