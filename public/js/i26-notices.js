// Notices stay hidden without JavaScript so expired guidance is never shown by default.
export function refreshDatedNotices(root = document, now = Date.now()) {
  for (const notice of root.querySelectorAll("[data-notice-expires]")) {
    const expires = Date.parse(notice.dataset.noticeExpires);
    notice.hidden = !Number.isFinite(expires) || now >= expires;
  }
}
