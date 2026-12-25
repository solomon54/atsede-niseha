// src/features/father/components/FatherDashboardClient.tsx

"use client";

import {
  ArrowRight,
  CheckCircle2,
  Church,
  Clock,
  LayoutDashboard,
  Link as LinkIcon,
  Loader2,
  MessageSquare,
  ScrollText,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import RegisterChildForm from "@/features/father/components/RegisterChildForm";
import { GovernorSidebar } from "@/features/governor/components/GovernorSidebar";
import { ImmersiveTransition } from "@/shared/components/ui/immersive-transition";
import { SanctuarySurface } from "@/shared/components/ui/sanctuary-surface";
import { StudentRecord } from "@/shared/types/index";
import { cn } from "@/shared/utils/utils";

import { InviteLinkButton } from "./InviteLinkButton";
import { ChildrenDirectory } from "./ChildrenDirectory";
import { useChildren } from "../hooks/useChildren";

/**
 * Tabs — compact + readable
 */
const TABS = [
  { id: "overview", label: "አጠቃላይ", icon: LayoutDashboard },
  { id: "directory", label: "የልጆች ዝርዝር", icon: Users },
  { id: "register", label: "አዲስ ልጅ መመዝገቢያ", icon: UserPlus },
  { id: "links", label: "የምዝገባ ሊንኮች", icon: LinkIcon },
] as const;

type TabId = (typeof TABS)[number]["id"];

interface Props {
  fatherId: string;
  fatherEotcId: string;
  isManagementMode?: boolean;
}

export default function FatherDashboardClient({
  fatherId,
  fatherEotcId,
  isManagementMode = false,
}: Props) {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [channelCount, setChannelCount] = useState<number | null>(null);
  const [loadingChannels, setLoadingChannels] = useState(true);

  const { data, loading, refetch, refreshQuietly } = useChildren(fatherEotcId);
  const children = (data || []) as StudentRecord[];

  useEffect(() => {
    fetch("/api/message/chanels", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setChannelCount(data.length);
        } else {
          setChannelCount(0);
        }
      })
      .catch(() => setChannelCount(0))
      .finally(() => setLoadingChannels(false));
  }, []);

  return (
    <ImmersiveTransition className="pt-3 pb-6 px-3 sm:px-5 md:px-8 relative min-h-screen">
      {isManagementMode && <GovernorSidebar />}

      {/* subtle background */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[45%] h-[45%] rounded-full bg-amber-100/10 blur-[100px]" />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto transition-all duration-500 w-full">
        {/* MANAGEMENT MODE */}
        {isManagementMode && (
          <div className="mb-4 flex items-center justify-between bg-slate-900 text-amber-200 px-4 py-2.5 rounded-xl border border-amber-900/20 shadow-md">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className="text-amber-400" />
              <span className="text-[10px] sm:text-xs font-black uppercase tracking-widest font-ethiopic">
                የበላይ ቁጥጥር — {fatherEotcId}
              </span>
            </div>
          </div>
        )}

        {/* HEADER (compressed) */}
        <header className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-white border border-amber-50 rounded-xl flex items-center justify-center shadow-sm shrink-0">
              <Church className="text-amber-600 w-5 h-5 sm:w-6 sm:h-6" />
            </div>

            <div className="min-w-0">
              <h1 className="text-[clamp(1rem,5vw,1.3rem)] font-black text-slate-900 truncate leading-none">
                አጸደ ንሰሐ
              </h1>
              <p className="text-[8px] font-bold text-amber-700 uppercase tracking-[0.25em] truncate">
                መንፈሳዊ መዝገብ
              </p>
            </div>
          </div>

          <SyncChannelsButton />
        </header>

        {/* TABS (ultra compact) */}
        <nav className="flex items-center gap-1 p-1 bg-slate-100/60 backdrop-blur rounded-2xl mb-5 overflow-x-auto no-scrollbar border border-white/60">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex-1 min-w-[80px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-xl transition-all",
                  isActive
                    ? "bg-white text-slate-900 shadow border border-amber-100"
                    : "text-slate-500"
                )}>
                <Icon
                  className={cn(
                    "w-3.5 h-3.5",
                    isActive ? "text-amber-600" : "text-slate-400"
                  )}
                />
                <span className="text-[9px] font-bold uppercase tracking-tight">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* MAIN CONTENT */}
        <main>
          <SanctuarySurface className="p-4 sm:p-6 md:p-8 min-h-[380px] relative">
            {loading ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 backdrop-blur-sm">
                <Loader2 className="animate-spin text-amber-600 mb-3 h-5 w-5" />
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                  መረጃ በመጫን ላይ...
                </p>
              </div>
            ) : (
              <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
                {/* OVERVIEW */}
                {activeTab === "overview" && (
                  <OverviewContent
                    childrenList={children}
                    channelCount={channelCount}
                    loadingChannels={loadingChannels}
                    onNavigateDirectory={() => setActiveTab("directory")}
                    onNavigateRegister={() => setActiveTab("register")}
                  />
                )}

                {/* DIRECTORY */}
                {activeTab === "directory" && (
                  <ChildrenDirectory
                    data={children}
                    onRegisterClick={() => setActiveTab("register")}
                    onChanged={refetch}
                  />
                )}

                {/* REGISTER */}
                {activeTab === "register" && (
                  <div className="max-w-2xl mx-auto space-y-4">
                    <InviteLinkButton
                      mode="compact"
                      onOpenLinks={() => setActiveTab("links")}
                    />
                    <RegisterChildForm
                      fatherId={fatherId}
                      fatherEotcId={fatherEotcId}
                      onSuccess={() => refreshQuietly()}
                      onViewChildren={() => {
                        refetch();
                        setActiveTab("directory");
                      }}
                    />
                  </div>
                )}

                {/* LINKS */}
                {activeTab === "links" && (
                  <div className="max-w-2xl mx-auto space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-black text-slate-900">የምዝገባ ሊንኮች</h2>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          የተፈጠሩ ሊንኮችን ይመልከቱ፣ ይቅዱ ወይም ይሰርዙ።
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("register")}
                        className="text-[10px] font-black text-[#9b2d30] hover:underline shrink-0"
                      >
                        ← ወደ ምዝገባ
                      </button>
                    </div>
                    <InviteLinkButton mode="manage" />
                  </div>
                )}
              </div>
            )}
          </SanctuarySurface>

          {/* FOOTER (tight) */}
          <footer className="mt-6 flex flex-col items-center gap-1.5">
            <div className="h-[1px] w-8 bg-amber-200/50" />
            <p className="text-[8px] text-slate-400 font-bold uppercase tracking-widest text-center px-3">
              መዝገበ ሃይማኖት — {new Date().getFullYear() - 8} ዓ.ም
            </p>
          </footer>
        </main>
      </div>
    </ImmersiveTransition>
  );
}

/**
 * OVERVIEW — Full Flock Metrics & Dynamic Messaging Integration
 */
function OverviewContent({
  childrenList,
  channelCount,
  loadingChannels,
  onNavigateDirectory,
  onNavigateRegister,
}: {
  childrenList: StudentRecord[];
  channelCount: number | null;
  loadingChannels: boolean;
  onNavigateDirectory: () => void;
  onNavigateRegister: () => void;
}) {
  const activeCount = childrenList.filter((c) => c.accountClaimed).length;
  const pendingCount = childrenList.length - activeCount;

  return (
    <div className="space-y-6">
      {/* ── METRIC CARDS GRID ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* TOTAL */}
        <div
          onClick={onNavigateDirectory}
          className="group relative overflow-hidden p-5 rounded-2xl bg-slate-900 text-white shadow-lg cursor-pointer hover:shadow-xl hover:bg-slate-800 transition-all">
          <Users className="absolute -top-3 -right-3 w-20 h-20 text-white/5 rotate-12 group-hover:scale-110 transition-transform" />
          <p className="text-[9px] font-black text-amber-400 uppercase tracking-widest mb-2 font-ethiopic">
            ጠቅላላ ልጆች
          </p>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl sm:text-4xl font-black leading-none">
              {childrenList.length}
            </span>
            <span className="text-[10px] font-bold text-slate-400">
              ልጆች
            </span>
          </div>
          <p className="text-[9px] text-amber-400/80 mt-2 font-ethiopic">
            ዝርዝሩን ለማየት ይጫኑ →
          </p>
        </div>

        {/* ACTIVE / CLAIMED */}
        <div
          onClick={onNavigateDirectory}
          className="relative overflow-hidden p-5 rounded-2xl bg-white border border-slate-100 shadow-sm cursor-pointer hover:shadow-md hover:border-emerald-200 transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider font-ethiopic">
              የጸኑ (Active)
            </span>
            <div className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 size={14} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-emerald-600 leading-none">
              {activeCount}
            </span>
            <span className="text-[10px] font-bold text-slate-400">
              አካውንት ያረጋገጡ
            </span>
          </div>
          <p className="text-[9px] text-slate-400 mt-2 font-ethiopic">
            የቃል ኪዳን ቁልፍ የተቀበሉ
          </p>
        </div>

        {/* PENDING */}
        <div
          onClick={onNavigateDirectory}
          className="relative overflow-hidden p-5 rounded-2xl bg-white border border-slate-100 shadow-sm cursor-pointer hover:shadow-md hover:border-amber-200 transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider font-ethiopic">
              በመጠባበቅ ላይ
            </span>
            <div className="w-6 h-6 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock size={14} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-amber-600 leading-none">
              {pendingCount}
            </span>
            <span className="text-[10px] font-bold text-slate-400">
              ማረጋገጫ የሚጠብቁ
            </span>
          </div>
          <p className="text-[9px] text-slate-400 mt-2 font-ethiopic">
            ያልጸና ጊዜያዊ አካውንት
          </p>
        </div>

        {/* MESSAGES */}
        <Link
          href="/messages"
          className="group relative overflow-hidden p-5 rounded-2xl bg-white border border-slate-100 shadow-sm hover:shadow-md hover:border-rose-200 transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider font-ethiopic">
              መልዕክቶች (Messages)
            </span>
            <div className="w-6 h-6 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <MessageSquare size={14} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900 group-hover:text-rose-600 transition-colors leading-none">
              {loadingChannels ? "…" : channelCount ?? 0}
            </span>
            <span className="text-[10px] font-bold text-slate-400">
              ንቁ ውይይቶች
            </span>
          </div>
          <p className="text-[9px] text-rose-600 font-bold mt-2 font-ethiopic flex items-center gap-1">
            <span>ወደ መልዕክት ሂድ</span>
            <ArrowRight size={10} className="group-hover:translate-x-1 transition-transform" />
          </p>
        </Link>
      </div>

      {/* ── QUICK ACTIONS BANNER ── */}
      <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h3 className="text-xs sm:text-sm font-black text-slate-800 font-ethiopic">
            ፈጣን የአገልግሎት አማራጮች
          </h3>
          <p className="text-[10px] text-slate-500 font-bold font-ethiopic mt-0.5">
            የመንፈሳዊ ልጆችን ዝርዝር ይጎብኙ፣ አዲስ ይመዝግቡ ወይም ውይይት ይጀምሩ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            onClick={onNavigateDirectory}
            className="flex-1 sm:flex-none px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black rounded-xl transition-all font-ethiopic shadow-xs active:scale-95">
            የልጆች ዝርዝር
          </button>
          <button
            onClick={onNavigateRegister}
            className="flex-1 sm:flex-none px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-black rounded-xl transition-all font-ethiopic shadow-xs active:scale-95">
            + አዲስ መዝግብ
          </button>
          <button
            onClick={async () => {
              try {
                const res = await fetch("/api/message/direct-admin", {
                  method: "POST",
                  credentials: "include",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({}),
                });
                const data = await res.json();
                if (!res.ok || !data?.channelId) throw new Error(data?.error || "Failed");
                window.location.href = `/messages?channelId=${encodeURIComponent(data.channelId)}`;
              } catch (e) {
                console.error("[direct-admin]", e);
                const msg = e instanceof Error ? e.message : "";
                alert(`System Administrator ውይይት መክፈት አልተቻለም።${msg ? ` (${msg})` : ""}`);
              }
            }}
            className="flex-1 sm:flex-none px-4 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-black rounded-xl transition-all shadow-xs active:scale-95">
            System Administrator
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * One-click button to provision/repair direct message channels for all claimed children
 */
function SyncChannelsButton() {
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState(false);

  const handleSync = async () => {
    try {
      setSyncing(true);
      const res = await fetch("/api/message/repair-channels", {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok) {
        setSynced(true);
        setTimeout(() => setSynced(false), 3000);
      }
    } catch (err) {
      console.error("[SyncChannels]", err);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <button
      onClick={handleSync}
      disabled={syncing}
      title="ያለፈቃድ የቀሩ ልጆችን የቀጥታ መልዕክት ማስተካከያ (Repair Direct Channels)"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 text-[10px] font-bold transition-all active:scale-95 disabled:opacity-50">
      {syncing ? (
        <Loader2 size={12} className="animate-spin text-amber-600" />
      ) : synced ? (
        <span className="text-emerald-700 font-bold">ተስተካክሏል ✓</span>
      ) : (
        <span>የቀጥታ ውይይት አስተካክል (Sync Direct)</span>
      )}
    </button>
  );
}

