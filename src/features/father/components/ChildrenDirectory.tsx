// src/features/father/components/ChildrenDirectory.tsx
"use client";

import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  GraduationCap,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  User,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { StudentRecord } from "@/shared/types";
import { academicProgressFromEntry } from "@/shared/utils/calendar/ethiopianCalendar";
import { cn } from "@/shared/utils/utils";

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

export function ChildrenDirectory({
  data,
  onRegisterClick,
}: {
  data: StudentRecord[];
  onRegisterClick?: () => void;
}) {
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

                {/* Quick Action Bar (Message, Video Call, Appointment) */}
                <div className="grid grid-cols-3 gap-1.5">
                  <Link
                    href={`/messages`}
                    title="ቀጥታ መልዕክት"
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 text-[10px] font-bold transition-colors">
                    <MessageSquare size={11} />
                    <span>መልዕክት</span>
                  </Link>

                  <Link
                    href={`/call/${childKey}`}
                    title="ቪዲዮ ጥሪ"
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-[10px] font-bold transition-colors">
                    <Video size={11} />
                    <span>ጥሪ</span>
                  </Link>

                  <Link
                    href={`/appointments`}
                    title="ቀጠሮ"
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 text-[10px] font-bold transition-colors">
                    <Calendar size={11} />
                    <span>ቀጠሮ</span>
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
