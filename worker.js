const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function looksLikeSpam(fd) {
  const g = n => (fd.get(n) || "").toString().trim();
  if (g("website")) return true; // hidden honeypot field
  const m = /^lacasa-(\d+)$/.exec(g("csrf"));
  const age = m ? Date.now() - Number(m[1]) : -1;
  if (age < 2000 || age > 6 * 60 * 60 * 1000) return true; // token missing, too fast or stale
  const arrival = g("arrival"), departure = g("departure");
  if (!ISO_DATE.test(arrival) || !ISO_DATE.test(departure)) return true;
  const a = Date.parse(arrival + "T00:00:00Z"), d = Date.parse(departure + "T00:00:00Z");
  if (isNaN(a) || isNaN(d) || d <= a) return true;
  const yesterday = Date.now() - 36 * 60 * 60 * 1000;
  if (a < yesterday || a > Date.now() + 2 * 366 * 24 * 60 * 60 * 1000) return true;
  return false;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

function token() {
  const a = new Uint8Array(32);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function auth(env, req) {
  const h = req.headers.get("Authorization");
  if (!h || !h.startsWith("Bearer ")) return false;
  const t = h.slice(7);
  const s = await env.DB.prepare(
    "SELECT * FROM sessions WHERE token=? AND expires_at>datetime('now')"
  ).bind(t).first();
  return !!s;
}

async function initDB(env) {
  await env.DB.exec(
    "CREATE TABLE IF NOT EXISTS enquiries (" +
    "id INTEGER PRIMARY KEY AUTOINCREMENT," +
    "name TEXT NOT NULL,email TEXT,phone TEXT," +
    "check_in TEXT,check_out TEXT,guests TEXT," +
    "room_type TEXT,message TEXT," +
    "status TEXT DEFAULT 'new'," +
    "created_at TEXT DEFAULT (datetime('now')))"
  );
  await env.DB.exec(
    "CREATE TABLE IF NOT EXISTS sessions (" +
    "token TEXT PRIMARY KEY," +
    "created_at TEXT DEFAULT (datetime('now'))," +
    "expires_at TEXT NOT NULL)"
  );
}

async function sendNotification(env, e) {
  try {
    const rows = [["Name", e.name], ["Email", e.email], ["Phone", e.phone], ["Check-in", e.check_in], ["Check-out", e.check_out], ["Guests", e.guests], ["Room Type", e.room_type], ["Message", e.message]];
    const html = "<h2>New Enquiry from " + (e.name || "Unknown") + "</h2><table>" + rows.map(r => '<tr><td style="padding:4px 12px;font-weight:bold;">' + r[0] + ':</td><td style="padding:4px 12px;">' + (r[1] || "-") + "</td></tr>").join("") + "</table>";
    const text = "New Enquiry\n\n" + rows.map(r => r[0] + ": " + (r[1] || "-")).join("\n");
    await env.EMAIL.send({ from: "enquiries@lacasahome.in", to: "lacasatvm@gmail.com", subject: "New Enquiry from " + (e.name || "Unknown"), html, text });
  } catch (err) {}
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }

    try { await initDB(env); } catch (e) {}

    if (url.pathname === "/csrf.php") {
      return json({ token: "lacasa-" + Date.now() });
    }

    if (url.pathname === "/send-enquiry.php" && request.method === "POST") {
      try {
        const fd = await request.formData();
        const g = n => (fd.get(n) || "").toString().trim();
        // Spam guard: real visitors use the page's form, which fetches a fresh
        // csrf token, leaves the hidden "website" field empty and only allows
        // real future dates. Bots that post directly fail these checks; they get
        // the normal thank-you reply so they don't adapt, but nothing is saved
        // or emailed.
        if (looksLikeSpam(fd)) {
          return json({ message: "Thank you! Your enquiry has been received." });
        }
        const enquiry = {
          name: g("name") || g("full_name") || "Unknown",
          email: g("email") || null,
          phone: g("phone") || g("mobile") || null,
          check_in: g("arrival") || g("check_in") || null,
          check_out: g("departure") || g("check_out") || null,
          guests: g("guests") || null,
          room_type: g("room_type") || g("room") || null,
          message: g("message") || g("notes") || null,
        };
        await env.DB.prepare(
          "INSERT INTO enquiries (name,email,phone,check_in,check_out,guests,room_type,message) VALUES (?,?,?,?,?,?,?,?)"
        ).bind(
          enquiry.name, enquiry.email, enquiry.phone, enquiry.check_in,
          enquiry.check_out, enquiry.guests, enquiry.room_type, enquiry.message
        ).run();
        await sendNotification(env, enquiry);
        return json({ message: "Thank you! Your enquiry has been received." });
      } catch (e) {
        return json({ message: "Please call +91 97469 98998." }, 500);
      }
    }

    if (!url.pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    if (url.pathname === "/api/enquiry" && request.method === "POST") {
      try {
        const b = await request.json();
        if (!b.name || !b.name.trim()) {
          return json({ error: "Name is required" }, 400);
        }
        const enquiry = {
          name: b.name.trim(),
          email: b.email?.trim() || null,
          phone: b.phone?.trim() || null,
          check_in: b.check_in?.trim() || null,
          check_out: b.check_out?.trim() || null,
          guests: b.guests?.trim() || null,
          room_type: b.room_type?.trim() || null,
          message: b.message?.trim() || null,
        };
        await env.DB.prepare(
          "INSERT INTO enquiries (name,email,phone,check_in,check_out,guests,room_type,message) VALUES (?,?,?,?,?,?,?,?)"
        ).bind(
          enquiry.name, enquiry.email, enquiry.phone, enquiry.check_in,
          enquiry.check_out, enquiry.guests, enquiry.room_type, enquiry.message
        ).run();
        await sendNotification(env, enquiry);
        return json({ success: true });
      } catch (e) {
        return json({ error: "Failed" }, 500);
      }
    }

    if (url.pathname === "/api/admin/login" && request.method === "POST") {
      try {
        const b = await request.json();
        if (b.password !== env.ADMIN_PASSWORD) {
          return json({ error: "Invalid password" }, 401);
        }
        const t = token();
        const exp = new Date(Date.now() + 86400000).toISOString();
        await env.DB.prepare(
          "INSERT INTO sessions (token,expires_at) VALUES (?,?)"
        ).bind(t, exp).run();
        return json({ success: true, token: t });
      } catch (e) {
        return json({ error: "Login failed" }, 500);
      }
    }

    if (!await auth(env, request)) {
      return json({ error: "Unauthorized" }, 401);
    }

    if (url.pathname === "/api/enquiries" && request.method === "GET") {
      const r = await env.DB.prepare(
        "SELECT * FROM enquiries ORDER BY created_at DESC"
      ).all();
      return json({ enquiries: r.results });
    }

    const m = url.pathname.match(/^\/api\/enquiries\/(\d+)$/);

    if (m && request.method === "GET") {
      const e = await env.DB.prepare("SELECT * FROM enquiries WHERE id=?")
        .bind(m[1]).first();
      if (!e) return json({ error: "Not found" }, 404);
      return json({ enquiry: e });
    }

    if (m && request.method === "PATCH") {
      try {
        const b = await request.json();
        const valid = ["new", "read", "replied", "archived"];
        if (!valid.includes(b.status)) {
          return json({ error: "Invalid status" }, 400);
        }
        await env.DB.prepare("UPDATE enquiries SET status=? WHERE id=?")
          .bind(b.status, m[1]).run();
        return json({ success: true });
      } catch (e) {
        return json({ error: "Update failed" }, 500);
      }
    }

    if (m && request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM enquiries WHERE id=?")
        .bind(m[1]).run();
      return json({ success: true });
    }

    return json({ error: "Not found" }, 404);
  },
};
