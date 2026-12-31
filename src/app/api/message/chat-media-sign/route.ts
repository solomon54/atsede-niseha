// src/app/api/message/chat-media-sign/route.ts
import { NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { requireSession } from "@/core/auth/requireSession";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB – our route guard

export async function POST(req: Request) {
  try {
    await requireSession();

    const formData = await req.formData();
    const file = formData.get("file");
    const channelId = String(formData.get("channelId") || "unknown_ledger");
    const rawName = String(formData.get("fileName") || `file_${Date.now()}`).trim() || `file_${Date.now()}`;
    const mimeType = String(formData.get("mimeType") || "application/octet-stream").trim() || "application/octet-stream";
    const sizeBytes = Number(formData.get("sizeBytes") || 0);

    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "ፋይል አልተገኘም (File not found)" }, { status: 400 });
    }
    if (sizeBytes <= 0) {
      return NextResponse.json({ error: "ባዶ ፋይል አይቀበልም (Empty file rejected)" }, { status: 400 });
    }
    if (sizeBytes > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `ፋይሉ በጣም ትልቅ ነው (Max ${MAX_FILE_SIZE / (1024 * 1024)}MB)` },
        { status: 413 }
      );
    }

    const resourceType = "raw"; // PDFs/docs default to raw
    const cleanPublicId = `${Date.now()}-${rawName.replace(/\.[^/.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "_")}`;
    const folder = `atsede_niseha/${channelId}`;

    const form = new FormData();
    form.append("file", file);
    form.append("api_key", process.env.CLOUDINARY_API_KEY!);
    form.append("timestamp", String(Math.floor(Date.now() / 1000)));
    form.append("signature", cloudinary.utils.api_sign_request({ folder, public_id: cleanPublicId }, process.env.CLOUDINARY_API_SECRET!));
    form.append("folder", folder);
    form.append("public_id", cleanPublicId);

    const uploadRes = await fetch(
      `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`,
      { method: "POST", body: form }
    );

    const uploadData = await uploadRes.json().catch(() => ({}));
    if (!uploadRes.ok) {
      const msg = uploadData?.error?.message || `Cloudinary upload failed (${uploadRes.status})`;
      return NextResponse.json({ error: msg }, { status: uploadRes.status });
    }

    return NextResponse.json({
      ok: true,
      secure_url: uploadData.secure_url,
      bytes: uploadData.bytes,
      width: uploadData.width ?? null,
      height: uploadData.height ?? null,
      duration: typeof uploadData.duration === "number" ? uploadData.duration : null,
      resource_type: uploadData.resource_type,
    });
  } catch (err: any) {
    console.error("[chat-media-sign] Failed:", err.message);
    return NextResponse.json({ error: err.message || "Upload failed" }, { status: 500 });
  }
}
