import assert from "node:assert/strict";
import test from "node:test";

import { canAccessDrafts } from "../draftAuth";

test("a Father can access only their own drafts", () => {
  assert.equal(canAccessDrafts({ uid: "father-1", role: "FATHER" }, "father-1"), true);
  assert.equal(canAccessDrafts({ uid: "father-1", role: "FATHER" }, "father-2"), false);
});

test("a Governor can manage any Father's drafts", () => {
  assert.equal(canAccessDrafts({ uid: "gov-1", role: "GOVERNOR" }, "father-2"), true);
});

test("students and unauthenticated actors are denied", () => {
  assert.equal(canAccessDrafts({ uid: "student-1", role: "STUDENT" }, "father-1"), false);
  assert.equal(canAccessDrafts({ uid: "student-1" }, "father-1"), false);
  assert.equal(canAccessDrafts(null, "father-1"), false);
  assert.equal(canAccessDrafts(undefined, "father-1"), false);
});

test("empty identifiers are denied", () => {
  assert.equal(canAccessDrafts({ uid: "", role: "FATHER" }, "father-1"), false);
  assert.equal(canAccessDrafts({ uid: "father-1", role: "FATHER" }, ""), false);
});
