import assert from "node:assert/strict";
import test from "node:test";

import {
  DRAFT_FIELD_KEYS,
  isValidDraftId,
  sanitizeDraftData,
} from "../draftSchema";

test("sanitizeDraftData drops photoUrl and unknown fields", () => {
  const result = sanitizeDraftData({
    secularName: "ዮሐንስ ተስፋዬ",
    christianName: "ጳውሎስ",
    photoUrl: "data:image/png;base64,AAAA",
    evil: { nested: true },
    unknownString: "should-not-stick",
  });

  assert.equal(result.secularName, "ዮሐንስ ተስፋዬ");
  assert.equal(result.christianName, "ጳውሎስ");
  assert.equal("photoUrl" in result, false);
  assert.equal("evil" in result, false);
  assert.equal("unknownString" in result, false);
});

test("sanitizeDraftData keeps known scalar fields only", () => {
  const result = sanitizeDraftData({
    region: "አማራ",
    entryYear: 2015,
    programDuration: "4",
    gender: "MALE",
    someArray: [1, 2, 3],
    someBoolean: true,
  });

  assert.equal(result.region, "አማራ");
  assert.equal(result.entryYear, 2015);
  assert.equal(result.programDuration, "4");
  assert.equal(result.gender, "MALE");
  assert.equal("someArray" in result, false);
  assert.equal("someBoolean" in result, false);
});

test("sanitizeDraftData narrows birthDate to numeric parts", () => {
  const result = sanitizeDraftData({
    birthDate: { year: 2010, month: 5, day: 12, injected: "x" },
  });

  assert.deepEqual(result.birthDate, { year: 2010, month: 5, day: 12 });
});

test("sanitizeDraftData rejects non-object input", () => {
  assert.deepEqual(sanitizeDraftData(null), {});
  assert.deepEqual(sanitizeDraftData("photo"), {});
  assert.deepEqual(sanitizeDraftData([1, 2]), {});
});

test("DRAFT_FIELD_KEYS never contains photoUrl", () => {
  assert.equal(
    (DRAFT_FIELD_KEYS as readonly string[]).includes("photoUrl"),
    false
  );
});

test("isValidDraftId accepts generated ids and rejects unsafe ones", () => {
  assert.equal(isValidDraftId("draft_1730000000000_abc12"), true);
  assert.equal(isValidDraftId("custom-id_1"), true);
  assert.equal(isValidDraftId(""), false);
  assert.equal(isValidDraftId("draft/with/slash"), false);
  assert.equal(isValidDraftId("x".repeat(141)), false);
  assert.equal(isValidDraftId(123), false);
  assert.equal(isValidDraftId(null), false);
});
