// src/services/call-state.ts
import "server-only";

import { adminDb } from "@/services/firebase/admin";
import {
  canActorPerformCallAction,
  getCallParticipantUids,
  isTerminalCallStatus as isTerminalStatus,
  resolveTerminalStatus,
  type CallActorAction,
} from "@/shared/domain/calling/callLifecycle";
import {
  buildCallMessageData as buildSharedCallMessageData,
  buildCallMessageUpdate,
  type CallLifecycleStatus,
  isRingingStale,
} from "@/shared/domain/messaging/callMessages";

export {
  type CallLifecycleStatus,
  isRingingStale,
  RINGING_WINDOW_MS,
} from "@/shared/domain/messaging/callMessages";

export const MAX_ACTIVE_CALL_DURATION_MS = 2 * 60 * 60 * 1000; // 2 hours

export type ActiveCallStatus = "ringing" | "answered";
export type CallParticipantRole = "caller" | "callee";

export interface UserCallState {
  activeCallId: string;
  status: ActiveCallStatus;
  channelId: string;
  role: CallParticipantRole;
  startedAt: number;
  updatedAt: number;
}

export interface CallRecord {
  callId: string;
  channelId: string;
  callerId: string;
  callerName: string;
  callerPhotoUrl?: string | null;
  callerRole?: string | null;
  status: CallLifecycleStatus;
  startedAt: number;
  answeredAt?: number | null;
  answeredBy?: string | null;
  joinedUserIds?: string[];
  declinedRecipientIds?: string[];
  endedAt?: number | null;
  durationSec?: number | null;
  isGroup: boolean;
  notifiedRecipientIds?: string[];
  busyRecipientIds?: string[];
  updatedAt?: number;
  failureReason?: string | null;
}

export function isTerminalCallStatus(
  status: unknown
): status is Exclude<CallLifecycleStatus, "ringing" | "answered"> {
  return isTerminalStatus(status);
}

/** Routes use this to enforce participant-level authorization before mutating state. */
export function assertCallActorCanAct(args: {
  call: CallRecord;
  actorUid: string | null | undefined;
  action: CallActorAction;
}): void {
  const decision = canActorPerformCallAction(args.call, args.actorUid, args.action);
  if (!decision.allowed) {
    const error: any = new Error("Forbidden");
    error.status = 403;
    error.reason = decision.reason;
    throw error;
  }
}

export function isActiveCallStatus(
  status: unknown,
  startedAt: unknown,
  now = Date.now()
): status is ActiveCallStatus {
  if (status === "answered") return true;
  if (status === "ringing") return !isRingingStale(status, startedAt, now);
  return false;
}

function userCallStateRef(uid: string) {
  return adminDb.collection("UserCallStates").doc(uid);
}

function callRef(callId: string) {
  return adminDb.collection("Calls").doc(callId);
}

export async function getCallRecord(callId: string): Promise<CallRecord | null> {
  const snap = await callRef(callId).get();
  if (!snap.exists) return null;
  const data = snap.data() || {};
  return { ...(data as CallRecord), callId: snap.id };
}

export async function claimUserForCall(args: {
  uid: string;
  callId: string;
  channelId: string;
  role: CallParticipantRole;
  status: ActiveCallStatus;
  startedAt: number;
  now?: number;
}): Promise<{ ok: true } | { ok: false; reason: "busy"; current?: UserCallState | null }> {
  const now = args.now ?? Date.now();
  const ref = userCallStateRef(args.uid);

  return adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = (snap.exists ? (snap.data() as UserCallState) : null) ?? null;

    if (current && current.activeCallId === args.callId) {
      tx.set(
        ref,
        {
          activeCallId: args.callId,
          status: args.status,
          channelId: args.channelId,
          role: args.role,
          startedAt: args.startedAt,
          updatedAt: now,
        } satisfies UserCallState,
        { merge: false }
      );
      return { ok: true as const };
    }

    if (current) {
      const markerLocallyActive = isActiveCallStatus(current.status, current.startedAt, now);

      // If marker appears active locally, OR marker says answered (check max duration staleness) / could be inconsistent,
      // consult authoritative call record before blocking forever or before allowing takeover.
      if (markerLocallyActive || current.status === "answered" || (current.status === "ringing" && isRingingStale(current.status, current.startedAt, now))) {
        const callSnap = await tx.get(callRef(current.activeCallId));
        if (callSnap.exists) {
          const call = { ...(callSnap.data() as CallRecord), callId: callSnap.id };
          const callStaleRinging = isRingingStale(call.status, call.startedAt, now);
          const callStaleAnswered =
            call.status === "answered" &&
            now - (call.answeredAt || call.startedAt || 0) > MAX_ACTIVE_CALL_DURATION_MS;
          const callActive =
            (call.status === "answered" && !callStaleAnswered) ||
            (call.status === "ringing" && !callStaleRinging);

          if (callActive) {
            // Authoritative call still active: block competing claim for different callId.
            // Self-heal answered-call marker drift so a failed promotion cannot become stale after 45s.
            if (call.status === "answered" && current.status !== "answered") {
              tx.set(
                ref,
                {
                  activeCallId: current.activeCallId,
                  status: "answered",
                  channelId: call.channelId || current.channelId,
                  role: current.role,
                  startedAt: call.startedAt || current.startedAt,
                  updatedAt: now,
                } satisfies UserCallState,
                { merge: false }
              );
            }
            console.info("[call-state] claim rejected: user active in call", {
              uid: args.uid,
              requestedCallId: args.callId,
              activeCallId: current.activeCallId,
              callStatus: call.status,
              callAgeMs: now - (call.startedAt || 0),
            });
            return { ok: false as const, reason: "busy" as const, current };
          }

          if (isTerminalCallStatus(call.status) || callStaleRinging || callStaleAnswered) {
            // Terminal/stale authoritative call: safe callId-scoped self-healing.
            // Delete only this old marker (same callId) before taking over with new call.
            tx.delete(ref);
            const next: UserCallState = {
              activeCallId: args.callId,
              status: args.status,
              channelId: args.channelId,
              role: args.role,
              startedAt: args.startedAt,
              updatedAt: now,
            };
            tx.set(ref, next, { merge: false });
            return { ok: true as const };
          }
        } else {
          // Missing authoritative call record: if marker is locally active (esp. answered), be conservative.
          const markerStaleAnswered =
            current.status === "answered" &&
            now - (current.updatedAt || current.startedAt || 0) > MAX_ACTIVE_CALL_DURATION_MS;
          if (markerLocallyActive && !markerStaleAnswered) {
            console.info("[call-state] claim rejected: missing call record but marker active", {
              uid: args.uid,
              requestedCallId: args.callId,
              activeCallId: current.activeCallId,
            });
            return { ok: false as const, reason: "busy" as const, current };
          }
          // Stale/non-active marker with missing call record can be cleared for self-healing.
          tx.delete(ref);
        }
      }
    }

    tx.set(
      ref,
      {
        activeCallId: args.callId,
        status: args.status,
        channelId: args.channelId,
        role: args.role,
        startedAt: args.startedAt,
        updatedAt: now,
      } satisfies UserCallState,
      { merge: false }
    );

    return { ok: true as const };
  });
}

export async function releaseUserCallStateIfMatch(args: {
  uid: string;
  callId: string;
  now?: number;
}): Promise<boolean> {
  const now = args.now ?? Date.now();
  const ref = userCallStateRef(args.uid);

  return adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const current = snap.data() as UserCallState;
    if (current.activeCallId !== args.callId) return false;
    tx.delete(ref);
    return true;
  }).catch(() => false);
}

export async function releaseUsersForCall(
  uids: string[],
  callId: string,
  now = Date.now()
): Promise<{ released: number; failed: string[] }> {
  const unique = [...new Set(uids.filter(Boolean))];
  const results = await Promise.all(
    unique.map(async (uid) => {
      try {
        const released = await releaseUserCallStateIfMatch({ uid, callId, now });
        return { uid, ok: true as const, released };
      } catch {
        return { uid, ok: false as const, released: false };
      }
    })
  );
  const failed = results.filter((r) => !r.ok).map((r) => r.uid);
  const released = results.filter((r) => r.released).length;
  return { released, failed };
}

/**
 * Best-effort reconciliation for a call that cannot be established/joined.
 * - Persists a terminal call state when possible (without creating an "active/joinable" ringing state)
 * - Releases only claims belonging to this callId
 * Never claims global multi-document atomicity; reports partial cleanup.
 */
export async function reconcileCallAsFailed(args: {
  callId: string;
  channelId: string;
  participantUids: string[];
  status?: "cancelled" | "ended" | "missed";
  reason?: string;
  now?: number;
}): Promise<{
  callPersisted: boolean;
  messagePersisted: boolean;
  claims: { released: number; failed: string[] };
}> {
  const now = args.now ?? Date.now();
  const status = args.status ?? "cancelled";
  const cref = callRef(args.callId);

  let callPersisted = false;
  let messagePersisted = false;
  let reconciledCall: CallRecord = {
    callId: args.callId,
    channelId: args.channelId,
    callerId: "",
    callerName: "",
    status,
    startedAt: now,
    isGroup: false,
  };

  try {
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(cref);
      const existing = snap.exists
        ? ({ ...(snap.data() as CallRecord), callId: snap.id } as CallRecord)
        : null;

      // Never resurrect/keep an active joinable ringing state for a failed
      // establishment. An already terminal record is authoritative.
      if (existing && isTerminalCallStatus(existing.status)) {
        reconciledCall = existing;
        callPersisted = true;
        return;
      }

      reconciledCall = {
        ...(existing || reconciledCall),
        callId: args.callId,
        channelId: args.channelId,
        status,
        endedAt: now,
        durationSec: 0,
        updatedAt: now,
        failureReason: args.reason || null,
      };
      tx.set(cref, reconciledCall, { merge: true });
    });
    callPersisted = true;
  } catch (e) {
    console.warn("[call-state] reconcileCallAsFailed: call persist failed", args.callId, e);
  }

  try {
    // Use the same complete artifact shape as a successful ring. A partial
    // `{ callDetails, editedAt }` row is invisible to delta sync and cannot
    // render as a CALL record.
    await persistCallMessageUpdate({
      channelId: args.channelId,
      call: reconciledCall,
      now,
    });
    messagePersisted = true;
  } catch (e) {
    console.warn("[call-state] reconcileCallAsFailed: message persist failed", args.callId, e);
  }

  const claims = await releaseUsersForCall(args.participantUids, args.callId, now);
  return { callPersisted, messagePersisted, claims };
}

export async function transitionCallToAnswered(args: {
  callId: string;
  channelId: string;
  actorUid: string;
  now?: number;
}): Promise<{
  ok: boolean;
  status: CallLifecycleStatus;
  call: CallRecord | null;
  transitioned: boolean;
  participantClaims?: { ok: boolean; failedUids: string[] };
}> {
  const now = args.now ?? Date.now();
  const cref = callRef(args.callId);

  const result = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(cref);
    if (!snap.exists) return { ok: false, status: "ended" as CallLifecycleStatus, call: null, transitioned: false };
    const call = { ...(snap.data() as CallRecord), callId: snap.id };
    if (call.channelId !== args.channelId) {
      return { ok: false, status: call.status, call, transitioned: false };
    }
    if (isTerminalCallStatus(call.status)) {
      return { ok: true, status: call.status, call, transitioned: false };
    }
    if (call.status === "answered") {
      const alreadyJoined = (call.joinedUserIds || []).includes(args.actorUid);
      if (!alreadyJoined) {
        const joinedUserIds = [
          ...new Set([...(call.joinedUserIds || [call.callerId]), args.actorUid]),
        ];
        const updated: CallRecord = {
          ...call,
          joinedUserIds,
          updatedAt: now,
        };
        tx.set(cref, updated, { merge: true });
        return { ok: true, status: call.status, call: updated, transitioned: true };
      }
      return { ok: true, status: call.status, call, transitioned: false };
    }
    if (call.status !== "ringing") {
      return { ok: false, status: call.status, call, transitioned: false };
    }

    const joinedUserIds = [
      ...new Set([
        ...(call.joinedUserIds || [call.callerId]),
        args.actorUid,
      ]),
    ];
    const answeredBy = call.answeredBy || args.actorUid;
    const updated: CallRecord = {
      ...call,
      status: "answered",
      answeredAt: call.answeredAt || now,
      answeredBy,
      joinedUserIds,
      updatedAt: now,
    };
    tx.set(cref, { ...updated, updatedAt: now }, { merge: true });
    return { ok: true, status: "answered" as CallLifecycleStatus, call: updated, transitioned: true };
  });

  let participantClaims: { ok: boolean; failedUids: string[] } | undefined;
  if (result.call && (result.transitioned || result.call.status === "answered")) {
    const isGroup = !!result.call.isGroup || (result.call.notifiedRecipientIds?.length || 0) > 1;
    const claimTargets = isGroup
      ? [...new Set([result.call.callerId, args.actorUid].filter(Boolean))]
      : [...new Set([args.actorUid, ...getCallParticipantUids(result.call)].filter(Boolean))];
    const outcomes = await Promise.all(
      claimTargets.map(async (uid) => {
        try {
          const claimRes = await claimUserForCall({
            uid,
            callId: args.callId,
            channelId: args.channelId,
            role: uid === result.call!.callerId ? "caller" : "callee",
            status: "answered",
            startedAt: result.call!.startedAt || now,
            now,
          });
          return claimRes.ok || (claimRes as any).current?.activeCallId === args.callId;
        } catch {
          return false;
        }
      })
    );
    const failedUids = claimTargets.filter((_, i) => !outcomes[i]);
    participantClaims = { ok: failedUids.length === 0, failedUids };
    if (failedUids.length > 0) {
      console.warn("[call-state] transitionCallToAnswered: participant claim sync incomplete", {
        callId: args.callId,
        failedUids,
      });
    }
  }

  return { ...result, participantClaims };
}

export async function transitionCallToTerminal(args: {
  callId: string;
  channelId: string;
  actorUid?: string;
  to: "declined" | "missed" | "cancelled" | "ended";
  durationSec?: number;
  now?: number;
}): Promise<{
  ok: boolean;
  status: CallLifecycleStatus;
  call: CallRecord | null;
  transitioned: boolean;
  claimRelease?: { released: number; failed: string[] };
}> {
  const now = args.now ?? Date.now();
  const cref = callRef(args.callId);

  const result = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(cref);
    if (!snap.exists) return { ok: false, status: "ended" as CallLifecycleStatus, call: null, transitioned: false };
    const call = { ...(snap.data() as CallRecord), callId: snap.id };
    if (call.channelId !== args.channelId) {
      return { ok: false, status: call.status, call, transitioned: false };
    }
    if (isTerminalCallStatus(call.status)) {
      return { ok: true, status: call.status, call, transitioned: false };
    }

    if (call.status === "answered" && args.to !== "ended") {
      // An answered call is active; it cannot be timed out as missed, cancelled, or declined.
      console.info("[call-state] transitionCallToTerminal rejected: call already answered", {
        callId: args.callId,
        channelId: args.channelId,
        requestedStatus: args.to,
      });
      return { ok: true, status: call.status, call, transitioned: false };
    }

    const finalStatus = resolveTerminalStatus(call.status, args.to) as CallLifecycleStatus;
    let durationSec = typeof call.durationSec === "number" ? call.durationSec : 0;

    if (call.status === "answered") {
      if (call.answeredAt) {
        const elapsed = Math.floor((now - call.answeredAt) / 1000);
        durationSec = Math.max(1, typeof args.durationSec === "number" ? args.durationSec : elapsed);
      } else if (typeof args.durationSec === "number") {
        durationSec = Math.max(0, args.durationSec);
      }
    } else {
      durationSec = 0;
    }

    const updated: CallRecord = {
      ...call,
      status: finalStatus,
      endedAt: call.status === "answered" ? call.endedAt || now : now,
      durationSec,
      updatedAt: now,
    };

    tx.set(cref, { ...updated, updatedAt: now }, { merge: true });
    return { ok: true, status: finalStatus, call: updated, transitioned: true };
  });

  let claimRelease: { released: number; failed: string[] } | undefined;
  if (result.call && (result.transitioned || isTerminalCallStatus(result.status))) {
    const participants = [
      result.call.callerId,
      ...(result.call.notifiedRecipientIds || []),
      ...(result.call.busyRecipientIds || []),
      args.actorUid || "",
    ].filter(Boolean);
    claimRelease = await releaseUsersForCall(participants, args.callId, now);
    if (claimRelease.failed.length > 0) {
      console.warn("[call-state] transitionCallToTerminal: claim release incomplete", {
        callId: args.callId,
        failed: claimRelease.failed,
        status: result.status,
      });
    }
  }

  return { ...result, claimRelease };
}

export async function declineRecipientInCall(args: {
  callId: string;
  channelId: string;
  actorUid: string;
  now?: number;
}): Promise<{
  ok: boolean;
  status: CallLifecycleStatus;
  call: CallRecord | null;
  allDeclined: boolean;
  transitioned: boolean;
  claimRelease?: { released: number; failed: string[] };
}> {
  const now = args.now ?? Date.now();
  const cref = callRef(args.callId);

  const result = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(cref);
    if (!snap.exists) {
      return { ok: false, status: "ended" as CallLifecycleStatus, call: null, allDeclined: false, transitioned: false };
    }
    const call = { ...(snap.data() as CallRecord), callId: snap.id };
    if (call.channelId !== args.channelId) {
      return { ok: false, status: call.status, call, allDeclined: false, transitioned: false };
    }
    if (isTerminalCallStatus(call.status)) {
      return { ok: true, status: call.status, call, allDeclined: false, transitioned: false };
    }
    if (call.status === "answered") {
      // Cannot decline an already answered call.
      return { ok: true, status: call.status, call, allDeclined: false, transitioned: false };
    }

    const isGroup = !!call.isGroup || (call.notifiedRecipientIds?.length || 0) > 1;
    const declinedRecipientIds = [
      ...new Set([...(call.declinedRecipientIds || []), args.actorUid]),
    ];

    if (!isGroup) {
      // 1:1 call: the only recipient declined. Call transitions to declined.
      const updated: CallRecord = {
        ...call,
        status: "declined",
        declinedRecipientIds,
        endedAt: now,
        durationSec: 0,
        updatedAt: now,
      };
      tx.set(cref, { ...updated, updatedAt: now }, { merge: true });
      return { ok: true, status: "declined" as CallLifecycleStatus, call: updated, allDeclined: true, transitioned: true };
    }

    // Group call:
    const notified = call.notifiedRecipientIds || [];
    const remainingNotified = notified.filter((uid) => !declinedRecipientIds.includes(uid));
    const allDeclined = remainingNotified.length === 0;

    if (allDeclined) {
      // All recipients declined without answering
      const updated: CallRecord = {
        ...call,
        status: "declined",
        declinedRecipientIds,
        endedAt: now,
        durationSec: 0,
        updatedAt: now,
      };
      tx.set(cref, { ...updated, updatedAt: now }, { merge: true });
      return { ok: true, status: "declined" as CallLifecycleStatus, call: updated, allDeclined: true, transitioned: true };
    }

    // Other recipients are still ringing. Call remains ringing for caller and remaining recipients.
    const updated: CallRecord = {
      ...call,
      declinedRecipientIds,
      updatedAt: now,
    };
    tx.set(cref, { ...updated, updatedAt: now }, { merge: true });
    return { ok: true, status: "ringing" as CallLifecycleStatus, call: updated, allDeclined: false, transitioned: false };
  });

  let claimRelease: { released: number; failed: string[] } | undefined;
  if (result.call) {
    if (result.allDeclined) {
      // Release claims for ALL participants
      const participants = [
        result.call.callerId,
        ...(result.call.notifiedRecipientIds || []),
        ...(result.call.busyRecipientIds || []),
        args.actorUid,
      ].filter(Boolean);
      claimRelease = await releaseUsersForCall(participants, args.callId, now);
    } else {
      // Only release claim for the actor who declined
      const released = await releaseUserCallStateIfMatch({ uid: args.actorUid, callId: args.callId, now });
      claimRelease = { released: released ? 1 : 0, failed: released ? [] : [args.actorUid] };
    }
  }

  return { ...result, claimRelease };
}

export async function leaveCallForActor(args: {
  callId: string;
  channelId: string;
  actorUid: string;
  now?: number;
}): Promise<{
  ok: boolean;
  status: CallLifecycleStatus;
  call: CallRecord | null;
  allLeft: boolean;
  transitioned: boolean;
  claimRelease?: { released: number; failed: string[] };
}> {
  const now = args.now ?? Date.now();
  const cref = callRef(args.callId);

  const result = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(cref);
    if (!snap.exists) {
      return { ok: false, status: "ended" as CallLifecycleStatus, call: null, allLeft: false, transitioned: false };
    }
    const call = { ...(snap.data() as CallRecord), callId: snap.id };
    if (call.channelId !== args.channelId) {
      return { ok: false, status: call.status, call, allLeft: false, transitioned: false };
    }
    if (isTerminalCallStatus(call.status)) {
      return { ok: true, status: call.status, call, allLeft: false, transitioned: false };
    }

    const isGroup = !!call.isGroup || (call.notifiedRecipientIds?.length || 0) > 1;
    const isCaller = args.actorUid === call.callerId;

    if (!isGroup || isCaller) {
      // 1:1 call, or caller ends the group call: terminate for everyone.
      const elapsed = call.answeredAt ? Math.floor((now - call.answeredAt) / 1000) : 0;
      const durationSec = Math.max(1, typeof call.durationSec === "number" ? call.durationSec : elapsed);
      const updated: CallRecord = {
        ...call,
        status: "ended",
        endedAt: call.endedAt || now,
        durationSec,
        updatedAt: now,
      };
      tx.set(cref, { ...updated, updatedAt: now }, { merge: true });
      return { ok: true, status: "ended" as CallLifecycleStatus, call: updated, allLeft: true, transitioned: true };
    }

    // Group call recipient leaving:
    const joined = (call.joinedUserIds || [call.callerId]).filter((uid) => uid !== args.actorUid);
    const allLeft = joined.length === 0;

    if (allLeft) {
      const elapsed = call.answeredAt ? Math.floor((now - call.answeredAt) / 1000) : 0;
      const durationSec = Math.max(1, typeof call.durationSec === "number" ? call.durationSec : elapsed);
      const updated: CallRecord = {
        ...call,
        status: "ended",
        joinedUserIds: joined,
        endedAt: call.endedAt || now,
        durationSec,
        updatedAt: now,
      };
      tx.set(cref, { ...updated, updatedAt: now }, { merge: true });
      return { ok: true, status: "ended" as CallLifecycleStatus, call: updated, allLeft: true, transitioned: true };
    }

    // Still participants remaining in call:
    const updated: CallRecord = {
      ...call,
      joinedUserIds: joined,
      updatedAt: now,
    };
    tx.set(cref, { ...updated, updatedAt: now }, { merge: true });
    return { ok: true, status: call.status, call: updated, allLeft: false, transitioned: false };
  });

  let claimRelease: { released: number; failed: string[] } | undefined;
  if (result.call) {
    if (result.allLeft) {
      const participants = [
        result.call.callerId,
        ...(result.call.notifiedRecipientIds || []),
        ...(result.call.busyRecipientIds || []),
        args.actorUid,
      ].filter(Boolean);
      claimRelease = await releaseUsersForCall(participants, args.callId, now);
    } else {
      const released = await releaseUserCallStateIfMatch({ uid: args.actorUid, callId: args.callId, now });
      claimRelease = { released: released ? 1 : 0, failed: released ? [] : [args.actorUid] };
    }
  }

  return { ...result, claimRelease };
}

export async function markRingingTimedOut(args: {
  callId: string;
  channelId: string;
  now?: number;
}): Promise<{ ok: boolean; status: CallLifecycleStatus; call: CallRecord | null; transitioned: boolean }> {
  return transitionCallToTerminal({
    callId: args.callId,
    channelId: args.channelId,
    to: "missed",
    now: args.now,
  });
}

export async function upsertCallArtifacts(args: {
  callId: string;
  channelId: string;
  call: CallRecord;
  messageData: Record<string, any>;
  now?: number;
}): Promise<void> {
  const now = args.now ?? Date.now();
  const msgRef = adminDb
    .collection("Channels")
    .doc(args.channelId)
    .collection("Messages")
    .doc(args.callId);

  await Promise.all([
    msgRef.set({ ...args.messageData, id: args.callId }, { merge: true }),
    callRef(args.callId).set({ ...args.call, updatedAt: now }, { merge: true }),
    adminDb
      .collection("Channels")
      .doc(args.channelId)
      .update({ lastMessageId: args.callId, lastMessageAt: args.call.startedAt })
      .catch(() => {}),
  ]);
}

/**
 * Write a complete, cursor-visible CALL artifact for a lifecycle transition.
 * Every answer/decline/end/timeout path uses this so partial legacy writes are
 * not reintroduced.
 */
export async function persistCallMessageUpdate(args: {
  channelId: string;
  call: CallRecord;
  now?: number;
}): Promise<Record<string, unknown>> {
  const now = args.now ?? Date.now();
  const patch = buildCallMessageUpdate(args.call, now);
  await adminDb
    .collection("Channels")
    .doc(args.channelId)
    .collection("Messages")
    .doc(args.call.callId)
    .set(patch, { merge: true });
  return patch;
}

export function buildCallMessageData(call: CallRecord) {
  return buildSharedCallMessageData(call);
}
