/**
 * EOTC Sacred Ledger — Shared Ethiopian Mobile Phone Validation & Sanitization
 *
 * Enforces strict 4-format validation across:
 * 1. Ethio Telecom (+251 format): +2519XXXXXXXX (exactly 13 characters, + followed by 12 digits)
 * 2. Ethio Telecom (09 format):    09XXXXXXXX    (exactly 10 digits)
 * 3. Safaricom     (+251 format): +2517XXXXXXXX (exactly 13 characters, + followed by 12 digits)
 * 4. Safaricom     (07 format):    07XXXXXXXX    (exactly 10 digits)
 *
 * Flags specific errors when digit count exceeds or is less than the exact required count,
 * or when non-mobile / non-supported operator prefixes are entered.
 */

export type MobileOperator = "ETHIO_TELECOM" | "SAFARICOM";
export type MobileFormat = "+2519" | "09" | "+2517" | "07";

export type PhoneValidationCode =
  | "EMPTY"
  | "INVALID_CHARACTERS"
  | "INVALID_OPERATOR_PREFIX"
  | "TOO_SHORT"
  | "TOO_LONG"
  | "VALID";

export interface PhoneValidationResult {
  valid: boolean;
  code: PhoneValidationCode;
  message: string;
  normalized?: string;
  operator?: MobileOperator;
  format?: MobileFormat;
  digitCount?: number;
  expectedCount?: number;
  diff?: number;
}

/**
 * Sanitizes raw user input by stripping spaces, hyphens, parentheses, and dots,
 * and standardizing international prefix notations (00251 -> +251).
 */
export function sanitizeEthiopianPhone(raw: string): string {
  if (!raw) return "";
  let sanitized = raw.trim().replace(/[\s\-().]/g, "");
  // Replace 00251 with +251
  if (sanitized.startsWith("00251")) {
    sanitized = "+251" + sanitized.slice(5);
  }
  // If user entered 2519 or 2517 without +, prepend +
  if (/^251[79]\d+$/.test(sanitized)) {
    sanitized = "+" + sanitized;
  }
  return sanitized;
}

/**
 * Strictly validates an Ethiopian mobile phone number according to the 4 official mobile formats.
 */
export function validateEthiopianPhone(raw: string): PhoneValidationResult {
  if (!raw || !raw.trim()) {
    return {
      valid: false,
      code: "EMPTY",
      message: "ስልክ ቁጥር ያስገቡ (Phone number is required)",
    };
  }

  const sanitized = sanitizeEthiopianPhone(raw);

  // Check for invalid non-numeric characters (except leading +)
  if (!/^\+?\d+$/.test(sanitized)) {
    return {
      valid: false,
      code: "INVALID_CHARACTERS",
      message: "የስልክ ቁጥሩ አሃዞችን ብቻ መያዝ አለበት። (Phone number must only contain digits)",
    };
  }

  const isInternational = sanitized.startsWith("+251");
  const isLocal = sanitized.startsWith("0");

  // Determine Operator Prefix
  // 1. Ethio Telecom (+2519 or 09)
  if (sanitized.startsWith("+2519")) {
    const digitsOnly = sanitized.slice(1); // "2519..."
    const expectedLength = 13; // '+' + 12 digits
    const actualLength = sanitized.length;
    const diff = actualLength - expectedLength;

    if (diff < 0) {
      const missing = Math.abs(diff);
      return {
        valid: false,
        code: "TOO_SHORT",
        operator: "ETHIO_TELECOM",
        format: "+2519",
        digitCount: digitsOnly.length,
        expectedCount: 12,
        diff: missing,
        message: `የኢትዮ ቴሌኮም ስልክ ቁጥር በ${missing} አሃዝ ጎድሏል፤ በትክክል 13 ቁምፊዎች (+2519XXXXXXXX) መሆን አለበት። (Ethio Telecom number is short by ${missing} digit${missing > 1 ? "s" : ""})`,
      };
    }
    if (diff > 0) {
      return {
        valid: false,
        code: "TOO_LONG",
        operator: "ETHIO_TELECOM",
        format: "+2519",
        digitCount: digitsOnly.length,
        expectedCount: 12,
        diff,
        message: `የኢትዮ ቴሌኮም ስልክ ቁጥር በ${diff} አሃዝ በዝቷል፤ በትክክል 13 ቁምፊዎች (+2519XXXXXXXX) መሆን አለበት። (Ethio Telecom number exceeds by ${diff} digit${diff > 1 ? "s" : ""})`,
      };
    }

    return {
      valid: true,
      code: "VALID",
      operator: "ETHIO_TELECOM",
      format: "+2519",
      normalized: sanitized,
      digitCount: 12,
      expectedCount: 12,
      diff: 0,
      message: "",
    };
  }

  if (sanitized.startsWith("09")) {
    const expectedLength = 10; // '09' + 8 digits
    const actualLength = sanitized.length;
    const diff = actualLength - expectedLength;

    if (diff < 0) {
      const missing = Math.abs(diff);
      return {
        valid: false,
        code: "TOO_SHORT",
        operator: "ETHIO_TELECOM",
        format: "09",
        digitCount: actualLength,
        expectedCount: 10,
        diff: missing,
        message: `የኢትዮ ቴሌኮም ስልክ ቁጥር በ${missing} አሃዝ ጎድሏል፤ በትክክል 10 አሃዞች (09XXXXXXXX) መሆን አለበት። (Ethio Telecom number is short by ${missing} digit${missing > 1 ? "s" : ""})`,
      };
    }
    if (diff > 0) {
      return {
        valid: false,
        code: "TOO_LONG",
        operator: "ETHIO_TELECOM",
        format: "09",
        digitCount: actualLength,
        expectedCount: 10,
        diff,
        message: `የኢትዮ ቴሌኮም ስልክ ቁጥር በ${diff} አሃዝ በዝቷል፤ በትክክል 10 አሃዞች (09XXXXXXXX) መሆን አለበት። (Ethio Telecom number exceeds by ${diff} digit${diff > 1 ? "s" : ""})`,
      };
    }

    return {
      valid: true,
      code: "VALID",
      operator: "ETHIO_TELECOM",
      format: "09",
      normalized: "+251" + sanitized.slice(1),
      digitCount: 10,
      expectedCount: 10,
      diff: 0,
      message: "",
    };
  }

  // 2. Safaricom Ethiopia (+2517 or 07)
  if (sanitized.startsWith("+2517")) {
    const digitsOnly = sanitized.slice(1); // "2517..."
    const expectedLength = 13; // '+' + 12 digits
    const actualLength = sanitized.length;
    const diff = actualLength - expectedLength;

    if (diff < 0) {
      const missing = Math.abs(diff);
      return {
        valid: false,
        code: "TOO_SHORT",
        operator: "SAFARICOM",
        format: "+2517",
        digitCount: digitsOnly.length,
        expectedCount: 12,
        diff: missing,
        message: `የሳፋሪኮም ስልክ ቁጥር በ${missing} አሃዝ ጎድሏል፤ በትክክል 13 ቁምፊዎች (+2517XXXXXXXX) መሆን አለበት። (Safaricom number is short by ${missing} digit${missing > 1 ? "s" : ""})`,
      };
    }
    if (diff > 0) {
      return {
        valid: false,
        code: "TOO_LONG",
        operator: "SAFARICOM",
        format: "+2517",
        digitCount: digitsOnly.length,
        expectedCount: 12,
        diff,
        message: `የሳፋሪኮም ስልክ ቁጥር በ${diff} አሃዝ በዝቷል፤ በትክክል 13 ቁምፊዎች (+2517XXXXXXXX) መሆን አለበት። (Safaricom number exceeds by ${diff} digit${diff > 1 ? "s" : ""})`,
      };
    }

    return {
      valid: true,
      code: "VALID",
      operator: "SAFARICOM",
      format: "+2517",
      normalized: sanitized,
      digitCount: 12,
      expectedCount: 12,
      diff: 0,
      message: "",
    };
  }

  if (sanitized.startsWith("07")) {
    const expectedLength = 10; // '07' + 8 digits
    const actualLength = sanitized.length;
    const diff = actualLength - expectedLength;

    if (diff < 0) {
      const missing = Math.abs(diff);
      return {
        valid: false,
        code: "TOO_SHORT",
        operator: "SAFARICOM",
        format: "07",
        digitCount: actualLength,
        expectedCount: 10,
        diff: missing,
        message: `የሳፋሪኮም ስልክ ቁጥር በ${missing} አሃዝ ጎድሏል፤ በትክክል 10 አሃዞች (07XXXXXXXX) መሆን አለበት። (Safaricom number is short by ${missing} digit${missing > 1 ? "s" : ""})`,
      };
    }
    if (diff > 0) {
      return {
        valid: false,
        code: "TOO_LONG",
        operator: "SAFARICOM",
        format: "07",
        digitCount: actualLength,
        expectedCount: 10,
        diff,
        message: `የሳፋሪኮም ስልክ ቁጥር በ${diff} አሃዝ በዝቷል፤ በትክክል 10 አሃዞች (07XXXXXXXX) መሆን አለበት። (Safaricom number exceeds by ${diff} digit${diff > 1 ? "s" : ""})`,
      };
    }

    return {
      valid: true,
      code: "VALID",
      operator: "SAFARICOM",
      format: "07",
      normalized: "+251" + sanitized.slice(1),
      digitCount: 10,
      expectedCount: 10,
      diff: 0,
      message: "",
    };
  }

  // 3. User entered an unsupported prefix or landline/foreign number
  if (isInternational) {
    return {
      valid: false,
      code: "INVALID_OPERATOR_PREFIX",
      message:
        "ትክክለኛ የኢትዮ ቴሌኮም (+2519...) ወይም የሳፋሪኮም (+2517...) የሞባይል ስልክ ቁጥር ያስገቡ። (Please enter a valid Ethio Telecom +2519... or Safaricom +2517... mobile number)",
    };
  }

  if (isLocal) {
    return {
      valid: false,
      code: "INVALID_OPERATOR_PREFIX",
      message:
        "ትክክለኛ የኢትዮ ቴሌኮም (09...) ወይም የሳፋሪኮም (07...) የሞባይል ስልክ ቁጥር ያስገቡ። (Please enter a valid Ethio Telecom 09... or Safaricom 07... mobile number)",
    };
  }

  return {
    valid: false,
    code: "INVALID_OPERATOR_PREFIX",
    message:
      "ስልክ ቁጥሩ በ 09... ወይም +2519... (ኢትዮ ቴሌኮም) አሊያም በ 07... ወይም +2517... (ሳፋሪኮም) መጀመር አለበት። (Phone number must start with 09 / +2519 or 07 / +2517)",
  };
}

