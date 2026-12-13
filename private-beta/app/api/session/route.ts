import { db, purgeEvidence, validOrigin } from "../../../lib/moderation";

export const dynamic = "force-dynamic";
type Any = Record<string, any>;

const reply = (
  data: Any,
  status = 200,
  extraHeaders: Record<string, string> = {}
) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });

const uuid = () => crypto.randomUUID();
const modes = ["video", "voice", "text"];
const reasons = [
  "Nudity or sexual content",
  "Harassment or threats",
  "Suspected minor",
  "Spam or scam",
  "Other",
];
const languages = [
  "Any",
  "English",
  "Hindi",
  "Tamil",
  "Telugu",
  "Bengali",
  "Marathi",
  "Gujarati",
  "Punjabi",
];
const num = (v: any) => (Number.isInteger(v) && v >= 0 ? v : 0);

const ACTOR_COOKIE = "ssvc_actor";
const ACTOR_RE = /^guest:[0-9a-f-]{36}$/i;

function isAdultDob(dob: unknown, nowMs: number): boolean {
  if (typeof dob !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return false;
  const [y, m, d] = dob.split("-").map(Number);
  if (y < 1900) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return false;
  }
  const today = new Date(nowMs);
  let age = today.getUTCFullYear() - y;
  const monthDiff = today.getUTCMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getUTCDate() < d)) {
    age--;
  }
  return age >= 18 && age <= 120;
}

function readActorCookie(req: Request): string | null {
  const header = req.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name === ACTOR_COOKIE) {
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      return ACTOR_RE.test(val) ? val : null;
    }
  }
  return null;
}

function makeActorCookie(actor: string, req: Request): string {
  const isHttps = req.url.startsWith("https://");
  return `${ACTOR_COOKIE}=${encodeURIComponent(actor)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${isHttps ? "; Secure" : ""}`;
}

export async function POST(req: Request) {
  try {
    if (
      !validOrigin(req) ||
      !req.headers.get("content-type")?.startsWith("application/json")
    ) {
      return reply({ error: "Cross-origin requests are not allowed." }, 403);
    }

    const raw = await req.text();
    if (raw.length > 24000) return reply({ error: "Request too large" }, 413);

    const body = JSON.parse(raw);
    const { action, id, token } = body;
    const D = db();
    const now = Date.now();

    let account = readActorCookie(req);

    // Expire abandoned sessions and short-lived transport messages. Reports are separate.
    if (action === "join") {
      if (!isAdultDob(body.dob, now)) {
        return reply({ error: "You must be 18 or older to join chat." }, 403);
      }
      if (!modes.includes(body.mode) || !languages.includes(body.lang)) {
        return reply(
          { error: "A supported mode and language are required." },
          400
        );
      }

      let setCookieHeader: string | null = null;
      if (!account) {
        account = `guest:${uuid()}`;
        setCookieHeader = makeActorCookie(account, req);
      }

      if (
        await D.prepare("SELECT actor FROM account_bans WHERE actor=?")
          .bind(account)
          .first()
      ) {
        return reply(
          { error: "Your account is restricted. Contact support to appeal." },
          403
        );
      }

      const sid = uuid(),
        key = uuid() + uuid();
      const recent = await D.prepare(
        "SELECT COUNT(*) AS total FROM sessions WHERE actor=? AND created>?"
      )
        .bind(account, now - 60000)
        .first();
      if (Number(recent?.total || 0) >= 6) {
        return reply(
          { error: "Too many new sessions. Try again in a minute." },
          429
        );
      }

      await D.batch([
        purgeEvidence(D, now),
        D.prepare("DELETE FROM signals WHERE created < ?").bind(now - 1800000),
        D.prepare(
          "UPDATE rooms SET ended=? WHERE ended IS NULL AND (a IN (SELECT id FROM sessions WHERE actor=?) OR b IN (SELECT id FROM sessions WHERE actor=?))"
        ).bind(now, account, account),
        D.prepare(
          "UPDATE sessions SET state='ended',room=NULL WHERE actor=? AND state<>'ended'"
        ).bind(account),
        D.prepare(
          "UPDATE rooms SET ended=? WHERE ended IS NULL AND (a IN (SELECT id FROM sessions WHERE seen < ?) OR b IN (SELECT id FROM sessions WHERE seen < ?))"
        ).bind(now, now - 30000, now - 30000),
        D.prepare("DELETE FROM sessions WHERE seen < ?").bind(now - 3600000),
        D.prepare(
          "DELETE FROM rooms WHERE ended IS NOT NULL AND ended < ?"
        ).bind(now - 3600000),
        D.prepare(
          "INSERT INTO sessions(id,token,mode,lang,seen,created,actor) VALUES(?,?,?,?,?,?,?)"
        ).bind(sid, key, body.mode, body.lang, now, now, account),
      ]);

      return reply(
        { id: sid, token: key },
        200,
        setCookieHeader ? { "Set-Cookie": setCookieHeader } : {}
      );
    }

    if (!account) {
      return reply({ error: "Session expired. Please start again." }, 401);
    }
    if (
      await D.prepare("SELECT actor FROM account_bans WHERE actor=?")
        .bind(account)
        .first()
    ) {
      return reply(
        { error: "Your account is restricted. Contact support to appeal." },
        403
      );
    }

    if (
      typeof id !== "string" ||
      typeof token !== "string" ||
      id.length !== 36 ||
      token.length !== 72
    ) {
      return reply({ error: "Invalid session" }, 401);
    }

    const me = await D.prepare(
      "SELECT id,mode,lang,state,room,seen,messages,actor FROM sessions WHERE id=? AND token=? AND actor=?"
    )
      .bind(id, token, account)
      .first();
    if (!me || now - me.seen > 60000) {
      return reply({ error: "Session expired. Please start again." }, 401);
    }

    const getRoom = () =>
      D.prepare("SELECT id,a,b,ended FROM rooms WHERE id=? AND (a=? OR b=?)")
        .bind(me.room, id, id)
        .first();

    if (action === "poll") {
      await D.prepare("UPDATE sessions SET seen=? WHERE id=?")
        .bind(now, id)
        .run();

      if (me.state === "waiting") {
        const rid = uuid();
        await D.batch([
          D.prepare(
            "INSERT INTO rooms(id,a,b,created) SELECT ?,own.id,other.id,? FROM sessions own JOIN sessions other ON other.id<>own.id WHERE own.id=? AND own.state='waiting' AND other.state='waiting' AND other.actor IS NOT NULL AND own.actor<>other.actor AND own.mode=other.mode AND (own.lang=other.lang OR own.lang='Any' OR other.lang='Any') AND other.seen>? AND NOT EXISTS(SELECT 1 FROM blocks WHERE (a=own.id AND b=other.id) OR(a=other.id AND b=own.id)) AND NOT EXISTS(SELECT 1 FROM account_bans WHERE actor IN (own.actor,other.actor)) AND NOT EXISTS(SELECT 1 FROM account_blocks WHERE (a=own.actor AND b=other.actor) OR(a=other.actor AND b=own.actor)) ORDER BY other.created LIMIT 1"
          ).bind(rid, now, id, now - 20000),
          D.prepare(
            "UPDATE sessions SET state='paired',room=? WHERE state='waiting' AND id IN (SELECT a FROM rooms WHERE id=? UNION SELECT b FROM rooms WHERE id=?)"
          ).bind(rid, rid, rid),
        ]);
      }

      const curr = await D.prepare("SELECT state,room FROM sessions WHERE id=?")
        .bind(id)
        .first();
      if (!curr.room) return reply({ state: curr.state, room: null, signals: [] });

      const room = await D.prepare(
        "SELECT r.id,r.a,r.b,r.ended,other.seen AS peer_seen FROM rooms r LEFT JOIN sessions other ON other.id=CASE WHEN r.a=? THEN r.b ELSE r.a END WHERE r.id=? AND (r.a=? OR r.b=?)"
      )
        .bind(id, curr.room, id, id)
        .first();

      if (!room || room.ended || !room.peer_seen || now - room.peer_seen > 30000) {
        if (room && !room.ended) {
          await D.prepare("UPDATE rooms SET ended=? WHERE id=? AND ended IS NULL")
            .bind(now, room.id)
            .run();
        }
        await D.prepare("UPDATE sessions SET state='ended',room=NULL WHERE id=?")
          .bind(id)
          .run();
        return reply({ state: "ended", room: null, signals: [] });
      }

      const out = await D.prepare(
        "SELECT id,kind,payload FROM signals WHERE room=? AND sender<>? AND id>? ORDER BY id LIMIT 50"
      )
        .bind(room.id, id, num(body.after))
        .all();

      return reply({
        state: "paired",
        room: room.id,
        initiator: room.a === id,
        signals: out.results || [],
      });
    }

    if (["next", "end", "block", "report"].includes(action)) {
      const room = me.room ? await getRoom() : null;
      if (["block", "report"].includes(action) && (!room || room.ended)) {
        return reply({ error: "No active match to report." }, 400);
      }

      const stmts = [];
      if (room) {
        const other = room.a === id ? room.b : room.a;
        const peer = await D.prepare("SELECT actor FROM sessions WHERE id=?")
          .bind(other)
          .first();
        if ((action === "block" || action === "report") && peer?.actor) {
          stmts.push(
            D.prepare(
              "INSERT OR IGNORE INTO account_blocks(a,b,created) VALUES(?,?,?)"
            ).bind(account, peer.actor, now)
          );
        }
        if (action !== "end") {
          stmts.push(
            D.prepare(
              "INSERT OR IGNORE INTO blocks(a,b,created) VALUES(?,?,?)"
            ).bind(id, other, now)
          );
        }
        if (action === "report") {
          if (!reasons.includes(body.category)) {
            return reply({ error: "Select a report category." }, 400);
          }
          const reportId = uuid();
          stmts.push(
            D.prepare(
              "INSERT INTO reports(id,room,reporter,reported,category,created,reporter_actor,reported_actor) VALUES(?,?,?,?,?,?,?,?)"
            ).bind(
              reportId,
              room.id,
              id,
              other,
              body.category,
              now,
              account,
              peer?.actor || null
            )
          );
          stmts.push(
            D.prepare(
              "INSERT INTO report_evidence(report_id,sender_role,payload,created) SELECT ?,CASE WHEN sender=? THEN 'reporter' ELSE 'reported' END,payload,? FROM (SELECT sender,payload FROM signals WHERE room=? AND kind='text' ORDER BY id DESC LIMIT 10)"
            ).bind(reportId, id, now, room.id)
          );
        }
        stmts.push(
          D.prepare(
            "UPDATE rooms SET ended=? WHERE id=? AND ended IS NULL"
          ).bind(now, room.id)
        );
        stmts.push(D.prepare("DELETE FROM signals WHERE room=?").bind(room.id));
      }

      stmts.push(
        D.prepare(
          "UPDATE sessions SET state=?,room=NULL,seen=?,messages=0 WHERE id=?"
        ).bind(action === "next" ? "waiting" : "ended", now, id)
      );
      await D.batch(stmts);

      return reply({
        state: action === "next" ? "waiting" : "ended",
        reported: action === "report",
      });
    }

    if (action === "signal") {
      if (!me.room || body.room !== me.room) {
        return reply({ error: "No active match." }, 403);
      }
      const room = await getRoom();
      if (!room || room.ended) return reply({ error: "Match ended." }, 409);

      const kind = body.kind;
      const p = body.payload;
      const allowed = ["offer", "answer", "ice", "text", "consent"];
      if (!allowed.includes(kind) || p === undefined || me.messages >= 500) {
        return reply({ error: "Signal limit reached." }, 429);
      }
      if (
        kind === "text" &&
        (typeof p !== "string" || p.trim().length === 0 || p.length > 500)
      ) {
        return reply({ error: "Message must be 1–500 characters." }, 400);
      }
      if (kind === "consent" && typeof p !== "boolean") {
        return reply({ error: "Invalid consent" }, 400);
      }
      if (
        ["offer", "answer"].includes(kind) &&
        (!p || typeof p.sdp !== "string" || p.type !== kind || p.sdp.length > 18000)
      ) {
        return reply({ error: "Invalid call signal" }, 400);
      }
      if (
        kind === "ice" &&
        (!p || typeof p.candidate !== "string" || p.candidate.length > 2000)
      ) {
        return reply({ error: "Invalid ICE signal" }, 400);
      }

      await D.batch([
        D.prepare(
          "UPDATE sessions SET messages=messages+1,seen=? WHERE id=? AND messages<500"
        ).bind(now, id),
        D.prepare(
          "INSERT INTO signals(room,sender,kind,payload,created) VALUES(?,?,?,?,?)"
        ).bind(me.room, id, kind, JSON.stringify(p), now),
      ]);
      return reply({ ok: true });
    }

    return reply({ error: "Unknown request" }, 400);
  } catch (e) {
    console.error("session route", String(e));
    return reply({ error: "Service temporarily unavailable. Try again." }, 503);
  }
}
