import { requireAdminSession } from "../../adminAuth.js";
import { checkPipelineHealth } from "../../pipeline-health/service.js";

// Do not cache session-protected operational details at the CDN.
export function createHandler({ check = checkPipelineHealth } = {}) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Vary", "Cookie");
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return res.status(405).json({ error: "Method not allowed" });
    }
    try { if (!requireAdminSession(req, res)) return; }
    catch { return res.status(401).json({ error: "Admin login required" }); }
    try { return res.status(200).json(await check()); }
    catch { return res.status(503).json({ error: "Pipeline check unavailable" }); }
  };
}
export default createHandler();
