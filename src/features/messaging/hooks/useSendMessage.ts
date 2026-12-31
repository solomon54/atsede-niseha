//src/features/messaging/hooks/useSendMessage.ts

/**
 * EOTC Sacred Ledger — Production-Grade Send Hook
 * ============================================================
 * Zero 'any' policy. Robust Media Reconciliation.
 */

"use client";

import { useState } from "react";

import { db, LocalLedgerMessage } from "../db/ladger-db";
import { encryptionService } from "../services/encryption.service";
import {
  ChannelID,
  MediaDescriptor,
  MessageID,
  MessageType,
  UID,
} from "../types/messaging.types";

interface SendOptions {
  channelId: ChannelID;
  content: string;
  type: MessageType;
  file?: File;
  isEncrypted?: boolean;
}

export function useSendMessage(senderId: UID) {
  const [isSending, setIsSending] = useState(false);

  const sendMessage = async (options: SendOptions) => {
    setIsSending(true);
    const clientMessageId = crypto.randomUUID();
    const tempId = `temp_${clientMessageId}` as MessageID;
    const now = Date.now();

    // 1. OPTIMISTIC PREVIEW & SIZE CAPTURE
    const localPreviewUrl = options.file
      ? URL.createObjectURL(options.file)
      : null;
    const fileSize = options.file?.size ?? 0;

    const optimisticMessage: LocalLedgerMessage = {
      id: tempId,
      clientMessageId,
      channelId: options.channelId,
      senderId: senderId,
      content: options.content,
      type: options.type,
      status: "sending",
      createdAt: now,
      isEncrypted: false,
      isRead: false,
      version: "v1",
      localBlob: options.file, // Keep binary in Ledger for instant offline access
      media: options.file
        ? {
            url: localPreviewUrl!,
            mimeType: options.file.type,
            sizeBytes: fileSize, // Ensure UI shows correct size immediately
          }
        : null,
    };

    try {
      // Add the "Sending..." state to Dexie
      await db.messages.add(optimisticMessage);

      // Queue in outbox immediately for persistent offline guarantee
      await db.outbox.put({
        operationId: `op_${clientMessageId}`,
        userId: senderId,
        channelId: options.channelId,
        type: "SEND_MESSAGE",
        payload: {
          channelId: options.channelId,
          content: options.content,
          type: options.type,
          media: optimisticMessage.media,
          clientMessageId,
          isEncrypted: options.isEncrypted,
          senderId,
        },
        status: "pending",
        retryCount: 0,
        createdAt: now,
      });

      let finalMedia: MediaDescriptor | null = null;
      let finalContent = options.content;
      let envelope = null;

      // 2. MEDIA UPLOAD (server‑signed, server‑uploaded – avoids Vercel body limit & CORS)
      if (options.file) {
        const form = new FormData();
        form.append("file", options.file);
        form.append("fileName", options.file.name);
        form.append("mimeType", options.file.type || "application/octet-stream");
        form.append("sizeBytes", String(options.file.size));
        form.append("channelId", options.channelId);

        const uploadRes = await fetch("/api/message/chat-media-sign", {
          method: "POST",
          body: form,
          credentials: "include",
          cache: "no-store",
        });

        if (!uploadRes.ok) {
          let uploadError =
            "ፋይሉን መጫን አልተቻለም። እባክዎ ኢንተርኔትዎን አረጋግጠው እንደገና ይሞክሩ።";
          try {
            const errData = await uploadRes.json();
            if (errData?.error) uploadError = errData.error;
          } catch {}
          throw new Error(uploadError);
        }

        const uploadData = await uploadRes.json();
        finalMedia = {
          url: uploadData.secure_url,
          mimeType: options.file.type || "application/octet-stream",
          originalName: options.file.name || "file",
          sizeBytes: uploadData.bytes || options.file.size || fileSize,
          width: uploadData.width ?? null,
          height: uploadData.height ?? null,
          durationSeconds:
            typeof uploadData.duration === "number" ? uploadData.duration : null,
          thumbnailUrl:
            uploadData.resource_type === "video"
              ? String(uploadData.secure_url || "").replace(/\.[^/.]+$/, ".jpg")
              : uploadData.secure_url ?? null,
        };

        // RECONCILIATION FIX: If server returns 0 or null size, force our local verified size
        if (
          finalMedia &&
          (!finalMedia.sizeBytes || finalMedia.sizeBytes === 0)
        ) {
          finalMedia.sizeBytes = fileSize;
        }

        // Persist media upload result into outbox row immediately so a crash will not re-upload
        await db.outbox.update(`op_${clientMessageId}`, {
          payload: {
            channelId: options.channelId,
            content: options.content,
            type: options.type,
            media: finalMedia,
            clientMessageId,
            isEncrypted: options.isEncrypted,
            senderId,
          },
        });
      }

      // 3. ENCRYPTION
      if (options.isEncrypted && finalContent) {
        const result = await encryptionService.encrypt(
          finalContent,
          options.channelId
        );
        finalContent = result.ciphertext;
        envelope = result.envelope;
      }

      // 4. REMOTE HANDSHAKE
      const response = await fetch("/api/message/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: options.channelId,
          content: finalContent,
          type: options.type,
          media: finalMedia,
          clientMessageId,
          isEncrypted: options.isEncrypted,
          encryption: envelope,
        }),
        credentials: "include",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("መልእክቱን ወደ መዝገቡ ማስገባት አልተቻለም።");
      }

      const result = await response.json();

      // 5. ATOMIC RECONCILIATION
      // Swap Temp ID for Server ID while preserving the localBlob binary
      await db.transaction("rw", [db.messages], async () => {
        await db.messages.delete(tempId);
        await db.messages.add({
          ...optimisticMessage,
          id: result.messageId as MessageID,
          content: finalContent,
          status: "sent",
          // Fallback to optimistic media if server response is malformed
          media: finalMedia || optimisticMessage.media,
          localBlob: options.file,
          encryption: envelope,
          isEncrypted: options.isEncrypted ?? false,
        });
      });

      // Handshake succeeded: remove operation from outbox
      await db.outbox.delete(`op_${clientMessageId}`);

      // Only revoke the optimistic blob URL once replaced by the uploaded media URL.
      // Revoking it while the message still renders the blob caused ERR_FILE_NOT_FOUND.
      if (localPreviewUrl && finalMedia?.url) URL.revokeObjectURL(localPreviewUrl);
    } catch (error: unknown) {
      if (typeof window !== "undefined" && !navigator.onLine) {
        // Offline: preserve "sending" state in Dexie and outbox for automatic sync upon reconnection
        console.log("[OFFLINE] Message preserved in outbox for background delivery:", clientMessageId);
        return;
      }

      const errorMessage =
        error instanceof Error ? error.message : "ያልታወቀ ስህተት አጋጥሟል።";
      console.error("❌ [SEND_ERROR]:", errorMessage);

      await db.messages.update(tempId, {
        status: "error",
        errorMessage: errorMessage,
      });

      throw error;
    } finally {
      setIsSending(false);
    }
  };

  return { sendMessage, isSending };
}
