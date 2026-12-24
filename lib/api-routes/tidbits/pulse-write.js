import { kv } from "@vercel/kv";
import { notifyPulse } from "../../notifications/pulse.js";
import { requireAdminSession } from "../../adminAuth.js";

console.log("Pulse-write route loaded at", Date.now());

const HISTORY_KEY = "pulse:history";
const HISTORY_LIMIT = 30;

function normalizeTimestamp(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

async function savePulseHistory(pulse) {
  const existing = await kv.get(HISTORY_KEY);
  const history = Array.isArray(existing) ? existing : [];
  let updatedExisting = false;

  const nextHistory = history
    .filter(Boolean)
    .map((item) => {
      if (item.timestamp === pulse.timestamp) {
        updatedExisting = true;
        return pulse;
      }
      return item;
    });

  if (!updatedExisting) {
    nextHistory.unshift(pulse);
  }

  await kv.set(HISTORY_KEY, nextHistory.slice(0, HISTORY_LIMIT));
}

async function endEvent(body, res) {
  const keys = ["pulse:headquarters", HISTORY_KEY];
  const [event, history] = await kv.mget(...keys);
  const conflict = () => res.status(409).json({ error: "Event or archive changed. Review the current event and try again." });
  if (!event || !event.headquarters || event.timestamp !== normalizeTimestamp(body.timestamp)
      || (event.editedAt ?? null) !== (body.editedAt ?? null)) return conflict();

  const endedAt = Date.now();
  const pulse = { ...event, headquartersActive: false, editedAt: endedAt };
  const items = history ?? [];
  const next = items.map(item => item?.timestamp === pulse.timestamp ? pulse : item);
  // A long-running event may have aged out of the rolling archive.
  if (!next.includes(pulse)) next.push(pulse);

  // Compare both records and commit together so a stale tab cannot remove a
  // replacement event or overwrite a regular Pulse published during this request.
  const saved = await kv.eval(`
    if redis.call('GET', KEYS[1]) ~= ARGV[1] or
       (redis.call('GET', KEYS[2]) or 'null') ~= ARGV[2] then return 0 end
    redis.call('MSET', KEYS[2], ARGV[3], KEYS[3], ARGV[4])
    return redis.call('DEL', KEYS[1])
  `, [...keys, "pulse:event-ended-at"], [
    JSON.stringify(event), JSON.stringify(history), JSON.stringify(next), String(endedAt)
  ]);
  if (!saved) return conflict();
  return res.status(200).json({ success: true, pulse });
}

async function shouldUpdateLatest(pulse, editing) {
  if (!editing) return true;
  const latest = await kv.get("pulse:latest");
  return !latest || latest.timestamp === pulse.timestamp;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!requireAdminSession(req, res)) return;

  try {
    if (req.body.action === "endEvent") return await endEvent(req.body, res);
    const { title, text, imageUrl, videoUrl, mediaUrl, mediaType, timestamp, headquarters, headquartersActive, gallery } = req.body;

    if (!title || !text) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    // Normalize media input
    const finalMediaUrl = mediaUrl || imageUrl || videoUrl || null;
    const existingTimestamp = normalizeTimestamp(timestamp);
    const editing = existingTimestamp != null;

    const images = Array.isArray(gallery) ? gallery.slice(0, 12).filter(url => {
      try { return new URL(url).protocol === "https:"; } catch { return false; }
    }) : [];
    const pulse = {
      headquarters: headquarters === true,
      headquartersActive: headquarters === true && headquartersActive !== false,
      gallery: images,
      title,
      text,
      mediaUrl: finalMediaUrl,
      mediaType: mediaType || null,
      timestamp: existingTimestamp || Date.now(),
      editedAt: editing ? Date.now() : null,
    };

    if (!pulse.headquarters && await shouldUpdateLatest(pulse, editing)) {
      await kv.set("pulse:latest", pulse);
    }
    await savePulseHistory(pulse);
    if (pulse.headquarters && pulse.headquartersActive) {
      await kv.set("pulse:headquarters", pulse);
    } else if (editing) {
      const pinned = await kv.get("pulse:headquarters");
      if (pinned?.timestamp === pulse.timestamp) {
        await kv.set("pulse:event-ended-at", Date.now());
        await kv.del("pulse:headquarters");
      }
    }

    const pushResult = await notifyPulse(pulse, { requested: req.body.sendPush, editing });
    return res.status(200).json({ success: true, pulse, pushResult });

  } catch (err) {
    console.error("Pulse write error:", err);
    return res.status(500).json({ error: "Failed to save pulse update" });
  }
}
