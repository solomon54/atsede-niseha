"use client";
// src/features/settings/components/DevicesSection.tsx

import {
  Check,
  Laptop,
  Loader2,
  LogOut,
  Monitor,
  ShieldAlert,
  Smartphone,
  Tablet,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { cn } from "@/shared/utils/utils";

interface Device {
  sessionId: string;
  label: string;
  browser: string;
  platform: string;
  createdAt: number;
  lastSeenAt: number;
  current: boolean;
}

function DeviceIcon({ platform }: { platform: string }) {
  const p = platform.toLowerCase();
  const cls = "w-4 h-4";
  if (p.includes("iphone") || p.includes("android") || p.includes("ipod")) {
    return <Smartphone className={cls} />;
  }
  if (p.includes("ipad") || p.includes("tablet")) {
    return <Tablet className={cls} />;
  }
  if (p.includes("mac") || p.includes("windows") || p.includes("linux")) {
    return <Laptop className={cls} />;
  }
  return <Monitor className={cls} />;
}

function timeAgo(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "አሁን";
  if (min < 60) return `ከ${min} ደቂቃ በፊት`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `ከ${hr} ሰዓት በፊት`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `ከ${day} ቀን በፊት`;
  const mo = Math.floor(day / 30);
  return `ከ${mo} ወር በፊት`;
}

export default function DevicesSection() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/auth/devices", {
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401) {
        window.location.assign("/");
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to load devices");
      setDevices(Array.isArray(data.devices) ? data.devices : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "መሣሪያዎቹን ማምጣት አልተቻለም።"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const flash = (text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const revokeOne = async (device: Device) => {
    if (device.current) return;
    const confirmed = window.confirm(
      `ይህን መሣሪያ (${device.label}) ከመለያዎ ማስወጣት ይፈልጋሉ?`
    );
    if (!confirmed) return;

    setBusyId(device.sessionId);
    try {
      const res = await fetch("/api/auth/devices/revoke", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: device.sessionId }),
      });
      if (res.status === 401) {
        window.location.assign("/");
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed");
      flash("መሣሪያው ከመለያዎ ተወግዷል።");
      await load();
    } catch {
      flash("መሣሪያውን ማስወጣት አልተቻለም።");
    } finally {
      setBusyId(null);
    }
  };

  const revokeOthers = async () => {
    const others = devices.filter((d) => !d.current).length;
    if (others === 0) return;
    const confirmed = window.confirm(
      `ከዚህ መሣሪያ በስተቀር በሌሎች ${others} መሣሪያዎች ላይ ካለው መለያ ይወጣል። ይቀጥሉ?`
    );
    if (!confirmed) return;

    setRevokingAll(true);
    try {
      const res = await fetch("/api/auth/devices/revoke", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      if (res.status === 401) {
        window.location.assign("/");
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed");
      flash("ሌሎች መሣሪያዎች ከመለያዎ ተወግደዋል።");
      await load();
    } catch {
      flash("ሌሎች መሣሪያዎችን ማስወጣት አልተቻለም።");
    } finally {
      setRevokingAll(false);
    }
  };

  const others = devices.filter((d) => !d.current).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <p className="text-[10px] font-semibold text-slate-500">
          {loading
            ? "በመፈለግ ላይ…"
            : `በ${devices.length} መሣሪያ ላይ ገብተዋል`}
        </p>
        {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-50 rounded-xl border border-red-100">
          <ShieldAlert className="w-4 h-4 text-red-500 shrink-0" />
          <p className="text-xs font-bold text-red-700">{error}</p>
        </div>
      )}

      {!loading && !error && (
        <ul className="space-y-2">
          {devices.map((device) => (
            <li
              key={device.sessionId}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-3 py-2.5",
                device.current
                  ? "border-emerald-100 bg-emerald-50/60"
                  : "border-slate-100 bg-white"
              )}
            >
              <div
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                  device.current
                    ? "bg-emerald-100 text-emerald-600"
                    : "bg-slate-100 text-slate-500"
                )}
              >
                <DeviceIcon platform={device.platform} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-xs font-bold text-slate-800">
                    {device.label}
                  </p>
                  {device.current && (
                    <span className="shrink-0 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-wide text-white">
                      ይህ መሣሪያ
                    </span>
                  )}
                </div>
                <p className="text-[9px] text-slate-400">
                  ንቁ · {timeAgo(device.lastSeenAt)}
                </p>
              </div>

              {!device.current && (
                <button
                  type="button"
                  onClick={() => revokeOne(device)}
                  disabled={busyId === device.sessionId}
                  className="flex shrink-0 items-center gap-1 rounded-lg border border-red-200 px-2 py-1.5 text-[9px] font-black uppercase tracking-wide text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
                >
                  {busyId === device.sessionId ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <LogOut className="w-3 h-3" />
                  )}
                  አስወጣ
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!loading && others > 0 && (
        <button
          type="button"
          onClick={revokeOthers}
          disabled={revokingAll}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
        >
          {revokingAll ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <LogOut className="w-3.5 h-3.5" />
          )}
          {revokingAll
            ? "በማስወጣት ላይ…"
            : `ሌሎች መሣሪያዎችን አስወጣ (${others})`}
        </button>
      )}

      {notice && (
        <div className="flex items-center gap-2 p-2.5 bg-emerald-50 rounded-xl border border-emerald-100">
          <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <p className="text-[10px] font-bold text-emerald-700">{notice}</p>
        </div>
      )}

      <p className="px-1 text-[9px] leading-relaxed text-slate-400">
        “አስወጣ” የሚለውን ሲጫኑ ያ መሣሪያ ወዲያውኑ ከመለያዎ ይወጣል። የይለፍ ቃልዎን
        ማወቅ የሌለው ሰው መለያዎን ከተጠቀመ ይህን ይጠቀሙ።
      </p>
    </div>
  );
}
