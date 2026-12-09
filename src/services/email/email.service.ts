import { resolve4, resolveMx } from "node:dns/promises";

import {
  EMAIL_MESSAGES,
  type EmailValidationCode,
  validateEmailAddress,
} from "@/shared/validations/email";

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const RESEND_API_URL = "https://api.resend.com/emails";

/**
 * Sender identity.
 *
 * Brevo v3 API keys start with `xkeysib-`. A key starting with `xsmtpsib-` is
 * an SMTP relay key and is *not* accepted by the v3 REST API, so we ignore it
 * here rather than firing a request that always returns 401.
 */
const BREVO_API_KEY = process.env.BREVO_API_KEY?.trim();
const BREVO_SENDER_EMAIL =
  process.env.BREVO_SENDER_EMAIL?.trim() || "atsedenis@gmail.com";
const BREVO_SENDER_NAME =
  process.env.BREVO_SENDER_NAME?.trim() || "አጸደ ንሰሐ";

/**
 * Resend fallback. `EMAIL_FROM` (or `RESEND_FROM`) must be an address on a
 * verified sending domain. `noreply@gixnexus.net.et` is the domain already
 * registered in the project's Resend account.
 */
const RESEND_API_KEY = process.env.RESEND_API_KEY?.trim();
const EMAIL_FROM =
  process.env.EMAIL_FROM?.trim() ||
  process.env.RESEND_FROM?.trim() ||
  "noreply@gixnexus.net.et";
const EMAIL_FROM_NAME =
  process.env.EMAIL_FROM_NAME?.trim() || BREVO_SENDER_NAME;

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://atsede-niseha-v1.vercel.app"
).replace(/\/+$/, "");

const hasBrevoApiKey = Boolean(BREVO_API_KEY?.startsWith("xkeysib-"));

function redact(value: unknown): string {
  if (typeof value === "string") return value.slice(0, 3) + "…";
  return "unknown";
}

export type EmailDeliverabilityCode =
  | EmailValidationCode
  | "NO_MX"
  | "DNS_ERROR";

export interface EmailDeliverabilityResult {
  valid: boolean;
  code: EmailDeliverabilityCode;
  message: string;
  normalized: string;
}

interface DomainCheck {
  valid: boolean;
  code: "VALID" | "NO_MX" | "DNS_ERROR";
  message: string;
  expiresAt: number;
}

const DOMAIN_CACHE_TTL_MS = 10 * 60 * 1000;
const domainCache = new Map<string, DomainCheck>();

async function domainAcceptsMail(domain: string): Promise<DomainCheck> {
  const cached = domainCache.get(domain);
  if (cached && cached.expiresAt > Date.now()) return cached;

  let result: DomainCheck;

  try {
    const mxRecords = await resolveMx(domain);
    if (mxRecords.length > 0) {
      result = { valid: true, code: "VALID", message: "", expiresAt: 0 };
    } else {
      // RFC 5321 allows falling back to an A/AAAA record when no MX exists.
      const aRecords = await resolve4(domain);
      result =
        aRecords.length > 0
          ? { valid: true, code: "VALID", message: "", expiresAt: 0 }
          : {
              valid: false,
              code: "NO_MX",
              message: EMAIL_MESSAGES.noMx,
              expiresAt: 0,
            };
    }
  } catch {
    try {
      const aRecords = await resolve4(domain);
      result =
        aRecords.length > 0
          ? { valid: true, code: "VALID", message: "", expiresAt: 0 }
          : {
              valid: false,
              code: "NO_MX",
              message: EMAIL_MESSAGES.noMx,
              expiresAt: 0,
            };
    } catch (error) {
      console.error(`[Email Verification Failed for domain: ${domain}]`, error);
      result = {
        valid: false,
        code: "DNS_ERROR",
        message: EMAIL_MESSAGES.unreachable,
        expiresAt: 0,
      };
    }
  }

  result.expiresAt = Date.now() + DOMAIN_CACHE_TTL_MS;
  domainCache.set(domain, result);
  return result;
}

/**
 * Validates syntax + placeholder/disposable blocklists and checks that the
 * domain actually publishes mail routing (MX, with an A-record fallback).
 */
export async function verifyEmailDeliverability(
  email: string
): Promise<EmailDeliverabilityResult> {
  const syntax = validateEmailAddress(email);
  if (!syntax.valid) return syntax;

  const domain = syntax.normalized.split("@")[1];
  const domainCheck = await domainAcceptsMail(domain);

  return {
    valid: domainCheck.valid,
    code: domainCheck.code,
    message: domainCheck.message,
    normalized: syntax.normalized,
  };
}

export interface SendEmailResult {
  success: boolean;
  provider?: "brevo" | "resend";
  status?: number;
  error?: unknown;
}

interface RegistrationEmailContent {
  toEmail: string;
  toName: string;
  subject: string;
  html: string;
  text: string;
  logLabel: string;
}

async function sendViaBrevo(
  content: RegistrationEmailContent,
  apiKey: string
): Promise<SendEmailResult> {
  try {
    const response = await fetch(BREVO_API_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: BREVO_SENDER_NAME,
          email: BREVO_SENDER_EMAIL,
        },
        to: [{ email: content.toEmail, name: content.toName }],
        subject: content.subject,
        htmlContent: content.html,
        textContent: content.text,
      }),
    });

    const data: unknown = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("[Brevo Email Sending Failed]", response.status, data);
      return {
        success: false,
        provider: "brevo",
        status: response.status,
        error: data,
      };
    }
    return { success: true, provider: "brevo" };
  } catch (error) {
    console.error("[Brevo Email Sending Failed]", error);
    return { success: false, provider: "brevo", error };
  }
}

async function sendViaResend(
  content: RegistrationEmailContent,
  apiKey: string
): Promise<SendEmailResult> {
  try {
    const response = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: `${EMAIL_FROM_NAME} <${EMAIL_FROM}>`,
        to: [content.toEmail],
        subject: content.subject,
        html: content.html,
        text: content.text,
      }),
    });

    const data: unknown = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("[Resend Email Sending Failed]", response.status, data);
      return {
        success: false,
        provider: "resend",
        status: response.status,
        error: data,
      };
    }
    return { success: true, provider: "resend" };
  } catch (error) {
    console.error("[Resend Email Sending Failed]", error);
    return { success: false, provider: "resend", error };
  }
}

/**
 * Sends the covenant token and site URL to the spiritual child.
 *
 * Provider order:
 *   1. Brevo v3 API — only when the key is a real v3 key (`xkeysib-`).
 *   2. Resend — when `RESEND_API_KEY` is set and `EMAIL_FROM` belongs to a
 *      verified sending domain.
 *
 * The returned result tells the registration API whether the message was
 * actually accepted, so the success screen can fall back to "copy the key and
 * deliver it yourself" instead of pretending the email went out.
 */
export async function sendChildRegistrationEmail(
  toEmail: string,
  childName: string,
  fatherName: string,
  token: string,
  christianName?: string
): Promise<SendEmailResult> {
  const claimLink = `${APP_URL}/claim?token=${token}`;
  const displayName = christianName
    ? `${childName} (${christianName})`
    : childName;
  const subject =
    "አጸደ ንሰሐ - መንፈሳዊ የቃል ኪዳን ቁልፍ (Your Spiritual Token)";

  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; background-color: #fdfcf6; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0;">
      <h2 style="color: #0f172a; text-align: center; font-size: 24px;">አጸደ ንሰሐ</h2>
      <p style="text-align: center; color: #b45309; font-size: 12px; letter-spacing: 2px; text-transform: uppercase;">Ecclesiastical Gateway</p>

      <hr style="border-color: #fef3c7; margin: 20px 0;" />

      <p style="color: #334155; font-size: 16px;">
        የተከበሩ <strong>${displayName}</strong>፣
      </p>
      <p style="color: #334155; font-size: 16px; line-height: 1.6;">
        በአባታችን <strong>${fatherName}</strong> የንሰሐ ልጅ ሆነው ስለተመዘገቡ እንኳን ደስ አለዎት።
        <br />
        ይህ የቃል ኪዳን ቁልፍዎ (Token) ነው። ይህንን ቁልፍ በመጠቀም ወደ ሥርዓቱ መግባት ይችላሉ።
      </p>

      <div style="background-color: #0f172a; padding: 24px; border-radius: 12px; text-align: center; margin: 30px 0;">
        <p style="color: #94a3b8; font-size: 12px; letter-spacing: 2px; margin-bottom: 12px;">የእርስዎ መለያ (TOKEN)</p>
        <p style="color: #fbbf24; font-size: 24px; font-family: monospace; font-weight: bold; margin: 0; letter-spacing: 4px;">
          ${token}
        </p>
      </div>

      <div style="text-align: center; margin-top: 30px;">
        <a href="${claimLink}" style="background-color: #0f172a; color: #ffffff; padding: 16px 32px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 14px; letter-spacing: 2px; display: inline-block;">
          ወደ ሲስተሙ ይግቡ (ACCESS ACCOUNT)
        </a>
      </div>

      <p style="color: #64748b; font-size: 12px; text-align: center; margin-top: 24px; line-height: 1.6;">
        የመግቢያ አድራሻ (Site): <a href="${APP_URL}" style="color: #b45309; word-break: break-all;">${APP_URL}</a><br />
        አልተሳካም ካለዎት ይህን ሊንክ ይጠቀሙ፦<br />
        <a href="${claimLink}" style="color: #b45309; word-break: break-all;">${claimLink}</a>
      </p>

      <p style="color: #94a3b8; font-size: 12px; text-align: center; margin-top: 40px; line-height: 1.5;">
        ይህ መልዕክት የተላከው በሲስተሙ ነው። እባክዎ ለዚህ ኢሜይል ምላሽ አይስጡ።<br />
        This is an automated message. Please do not reply.
      </p>
    </div>
  `;

  const text = [
    `አጸደ ንሰሐ - መንፈሳዊ የቃል ኪዳን ቁልፍ`,
    ``,
    `የተከበሩ ${displayName}፣`,
    `በአባታችን ${fatherName} የንሰሐ ልጅ ሆነው ስለተመዘገቡ እንኳን ደስ አለዎት።`,
    ``,
    `የእርስዎ መለያ (TOKEN): ${token}`,
    ``,
    `የመግቢያ አድራሻ (Site): ${APP_URL}`,
    `ወደ ሲስተሙ ለመግባት: ${claimLink}`,
    ``,
    `ይህ መልዕክት የተላከው በሲስተሙ ነው። እባክዎ ለዚህ ኢሜይል ምላሽ አይስጡ።`,
    `This is an automated message. Please do not reply.`,
  ].join("\n");

  const content: RegistrationEmailContent = {
    toEmail,
    toName: childName,
    subject,
    html,
    text,
    logLabel: "Registration",
  };

  const result = await dispatchEmail(content);
  if (!result.success) {
    // Preserve the manual-delivery fallback diagnostics from the original
    // implementation (used when no email provider can deliver).
    console.warn(`[Email Service] Token: ${token} | Site: ${APP_URL}`);
  }
  return result;
}

/**
 * Shared provider chain: Brevo v3 first (only for real `xkeysib-` keys), then
 * Resend. Returns a structured result so callers can react to real failures.
 */
async function dispatchEmail(
  content: RegistrationEmailContent
): Promise<SendEmailResult> {
  const failures: string[] = [];

  if (hasBrevoApiKey && BREVO_API_KEY) {
    const brevo = await sendViaBrevo(content, BREVO_API_KEY);
    if (brevo.success) return brevo;
    failures.push(`brevo:${brevo.status ?? "error"}`);
  } else if (BREVO_API_KEY) {
    console.warn(
      "[Email Service] BREVO_API_KEY looks like an SMTP key, not a v3 API key:",
      redact(BREVO_API_KEY),
      "— skipping Brevo."
    );
  }

  if (RESEND_API_KEY) {
    const resend = await sendViaResend(content, RESEND_API_KEY);
    if (resend.success) return resend;
    failures.push(`resend:${resend.status ?? "error"}`);
  }

  if (!hasBrevoApiKey && !RESEND_API_KEY) {
    console.warn("[Email Service] No usable email provider configured.");
  }
  console.warn(
    `[Email Service] ${content.logLabel} email was not sent to ${content.toEmail}.`
  );

  return {
    success: false,
    error: failures.join(", ") || "No usable email provider configured",
  };
}

/**
 * Security alert sent to the account owner when a new device signs in.
 *
 * This is deliberately independent of delivery success: it never blocks or
 * fails sign-in. If email is not configured yet, it silently no-ops.
 */
export async function sendNewDeviceEmail(params: {
  toEmail: string;
  recipientName?: string;
  deviceLabel: string;
  browser: string;
  platform: string;
  ip?: string;
  when?: number;
}): Promise<SendEmailResult> {
  const when = new Date(params.when ?? Date.now());
  const whenText = when.toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Addis_Ababa",
  });
  const where = params.ip ? ` · IP ${params.ip}` : "";
  const subject = "አጸደ ንሰሐ — አዲስ መሣሪያ ገብቷል (New device sign-in)";

  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; background-color: #fdfcf6; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0;">
      <h2 style="color: #0f172a; text-align: center; font-size: 22px; margin: 0;">አጸደ ንሰሐ</h2>
      <p style="text-align: center; color: #b45309; font-size: 12px; letter-spacing: 2px; text-transform: uppercase; margin-top: 4px;">Security Alert</p>

      <hr style="border-color: #fef3c7; margin: 18px 0;" />

      <p style="color: #334155; font-size: 16px;">
        ${params.recipientName ? `የተከበሩ ${params.recipientName}፣` : "ሰላም፣"}
      </p>
      <p style="color: #334155; font-size: 15px; line-height: 1.6;">
        አዲስ መሣሪያ በመለያዎ ገብቷል። ይህ እርስዎ ካልሆኑ፣ ወዲያውኑ የይለፍ ቃልዎን ይቀይሩ
        እና በቅንብሮች → መሣሪያዎች ላይ ገብተው ያንን መሣሪያ ያስወጡ።
      </p>

      <div style="background-color: #0f172a; padding: 18px 20px; border-radius: 12px; margin: 24px 0; color: #e2e8f0;">
        <p style="margin: 0 0 6px; font-size: 12px; letter-spacing: 1px; color: #94a3b8;">መሣሪያ (DEVICE)</p>
        <p style="margin: 0; font-size: 18px; font-weight: bold; color: #fbbf24;">${params.deviceLabel}</p>
        <p style="margin: 8px 0 0; font-size: 12px; color: #cbd5e1;">${whenText}${where}</p>
      </div>

      <p style="color: #64748b; font-size: 13px; text-align: center;">
        <a href="${APP_URL}/settings" style="color: #b45309; font-weight: bold; text-decoration: none;">
          መሣሪያዎችን ይመልከቱ / Review devices
        </a>
      </p>

      <p style="color: #94a3b8; font-size: 12px; text-align: center; margin-top: 28px;">
        This is an automated security notice. Please do not reply.
      </p>
    </div>
  `;

  const text = [
    "አጸደ ንሰሐ — አዲስ መሣሪያ ገብቷል (New device sign-in)",
    "",
    params.recipientName ? `የተከበሩ ${params.recipientName}፣` : "ሰላም፣",
    "አዲስ መሣሪያ በመለያዎ ገብቷል። ይህ እርስዎ ካልሆኑ፣ የይለፍ ቃልዎን ይቀይሩ እና",
    "በቅንብሮች → መሣሪያዎች ላይ ገብተው መሣሪያውን ያስወጡ።",
    "",
    `መሣሪያ: ${params.deviceLabel}`,
    `ጊዜ: ${whenText}${where}`,
    `አድራሻ: ${APP_URL}/settings`,
    "",
    "This is an automated security notice. Please do not reply.",
  ].join("\n");

  return dispatchEmail({
    toEmail: params.toEmail,
    toName: params.recipientName || "Atsede Niseha",
    subject,
    html,
    text,
    logLabel: "New-device",
  });
}
