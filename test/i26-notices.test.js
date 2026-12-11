import test from "node:test";
import assert from "node:assert/strict";
import { refreshDatedNotices } from "../public/js/i26-notices.js";

test("blasting notice expires at midnight Eastern on December 18, including on an open page", () => {
  const notice = { dataset: { noticeExpires: "2026-12-18T00:00:00-05:00" }, hidden: true };
  const root = { querySelectorAll: () => [notice] };
  refreshDatedNotices(root, Date.parse("2026-12-18T04:59:59Z"));
  assert.equal(notice.hidden, false);
  refreshDatedNotices(root, Date.parse("2026-12-18T05:00:00Z"));
  assert.equal(notice.hidden, true);
});

test("invalid or missing expiry fails closed", () => {
  const notices = [{ dataset: {}, hidden: false }, { dataset: { noticeExpires: "invalid" }, hidden: false }];
  refreshDatedNotices({ querySelectorAll: () => notices });
  assert.ok(notices.every((notice) => notice.hidden));
});
