import assert from "node:assert/strict";
import test from "node:test";

import {
  sanitizeEthiopianPhone,
  validateEthiopianPhone,
} from "../phone";

test("Ethio Telecom valid 09 and +2519 formats sanitize and validate", () => {
  // Local 10 digits
  const local = validateEthiopianPhone("0911234567");
  assert.equal(local.valid, true);
  assert.equal(local.operator, "ETHIO_TELECOM");
  assert.equal(local.format, "09");
  assert.equal(local.normalized, "+251911234567");

  // Local with spaces/hyphens
  const localFormatted = validateEthiopianPhone("09 11-23 45 67");
  assert.equal(localFormatted.valid, true);
  assert.equal(localFormatted.normalized, "+251911234567");

  // International 13 chars
  const intl = validateEthiopianPhone("+251911234567");
  assert.equal(intl.valid, true);
  assert.equal(intl.operator, "ETHIO_TELECOM");
  assert.equal(intl.format, "+2519");
  assert.equal(intl.normalized, "+251911234567");

  // International with parens/dashes/00
  const intlFormatted = validateEthiopianPhone("00251-911-(234567)");
  assert.equal(intlFormatted.valid, true);
  assert.equal(intlFormatted.normalized, "+251911234567");
});

test("Safaricom valid 07 and +2517 formats sanitize and validate", () => {
  // Local 10 digits
  const local = validateEthiopianPhone("0711234567");
  assert.equal(local.valid, true);
  assert.equal(local.operator, "SAFARICOM");
  assert.equal(local.format, "07");
  assert.equal(local.normalized, "+251711234567");

  // International 13 chars
  const intl = validateEthiopianPhone("+251711234567");
  assert.equal(intl.valid, true);
  assert.equal(intl.operator, "SAFARICOM");
  assert.equal(intl.format, "+2517");
  assert.equal(intl.normalized, "+251711234567");
});

test("Exact digit count validation catches less or greater numbers by 1 or more", () => {
  // Less by 1 on 09 (9 digits)
  const short09 = validateEthiopianPhone("091123456");
  assert.equal(short09.valid, false);
  assert.equal(short09.code, "TOO_SHORT");
  assert.equal(short09.diff, 1);
  assert.match(short09.message, /1 አሃዝ ጎድሏል/);

  // Greater by 1 on 09 (11 digits)
  const long09 = validateEthiopianPhone("09112345678");
  assert.equal(long09.valid, false);
  assert.equal(long09.code, "TOO_LONG");
  assert.equal(long09.diff, 1);
  assert.match(long09.message, /1 አሃዝ በዝቷል/);

  // Less by 1 on +2519 (12 chars instead of 13)
  const shortIntl = validateEthiopianPhone("+25191123456");
  assert.equal(shortIntl.valid, false);
  assert.equal(shortIntl.code, "TOO_SHORT");
  assert.equal(shortIntl.diff, 1);

  // Greater by 1 on +2519 (14 chars instead of 13)
  const longIntl = validateEthiopianPhone("+2519112345678");
  assert.equal(longIntl.valid, false);
  assert.equal(longIntl.code, "TOO_LONG");
  assert.equal(longIntl.diff, 1);

  // Less by 1 on 07 (9 digits)
  const short07 = validateEthiopianPhone("071123456");
  assert.equal(short07.valid, false);
  assert.equal(short07.code, "TOO_SHORT");
  assert.equal(short07.diff, 1);
  assert.match(short07.message, /1 አሃዝ ጎድሏል/);

  // Greater by 1 on 07 (11 digits)
  const long07 = validateEthiopianPhone("07112345678");
  assert.equal(long07.valid, false);
  assert.equal(long07.code, "TOO_LONG");
  assert.equal(long07.diff, 1);
  assert.match(long07.message, /1 አሃዝ በዝቷል/);
});

test("Rejects unsupported prefixes (landlines, other countries, invalid codes)", () => {
  // Landline 011...
  const landline = validateEthiopianPhone("0111234567");
  assert.equal(landline.valid, false);
  assert.equal(landline.code, "INVALID_OPERATOR_PREFIX");

  // Invalid local prefix 08...
  const invalid08 = validateEthiopianPhone("0811234567");
  assert.equal(invalid08.valid, false);
  assert.equal(invalid08.code, "INVALID_OPERATOR_PREFIX");

  // Invalid international +1...
  const foreign = validateEthiopianPhone("+12025550123");
  assert.equal(foreign.valid, false);
  assert.equal(foreign.code, "INVALID_OPERATOR_PREFIX");

  // Empty string
  const empty = validateEthiopianPhone("");
  assert.equal(empty.valid, false);
  assert.equal(empty.code, "EMPTY");
});

