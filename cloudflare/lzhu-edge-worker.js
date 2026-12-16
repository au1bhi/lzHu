const ALLOWED_ORIGINS = new Set([
  "https://au1bhi.com",
  "https://www.au1bhi.com",
  "http://127.0.0.1:4000",
  "http://localhost:4000",
]);

const CF_HANDLE = "Au1Bhi";
const CF_KV_KEY = "cf:Au1Bhi:v1";
const STATUS_KV_KEY = "status:ip-data:v1";
const STATUS_ORIGIN = "https://notellm.au1bhi.com/network-status/ip-data";
const R2_MONTHLY_READ_CAP = 100000;
const ALLOWED_R2_FILES = new Set([
  "CACPC-1st.pdf",
  "contest-54320-z.pdf",
  "WorldQuant-Challenge-Gold-Certificate.pdf",
  "泉信科创节-题目册.pdf",
]);

const CV_GROUNDING_PROMPT = `You are a concise, factual assistant on Lizhong Hu's (胡力中) personal website (au1bhi.com).
Answer ONLY using the verified facts below. If asked something not in these facts, say so plainly without guessing. Reply in the same language as the user's question (Chinese or English). Keep answers under 180 words.

Verified facts about Lizhong Hu (胡力中):
- Education (2023–2027, expected): Dual-degree Sino-American 4+0 undergraduate program in China — Quanzhou University of Information Engineering (Software Engineering, Sino-foreign Cooperation, GPA 3.1/4.0) & Slippery Rock University (BS in Information Systems, GPA 3.583/4.000).
- Research Interests: Information Retrieval, Verifiable Retrieval-Augmented Generation (RAG), Algorithms & Data Structures, Software & Distributed Systems.
- Technical Experience:
  1. Sinotech Xinrui (Beijing) Co., Ltd. — TOC Operator (7–22 Sep 2026, Gifu, Japan): 20th Asian Games Aichi-Nagoya 2026 football broadcast technical support at Gifu Nagaragawa Stadium (host broadcaster: CMG-IMP). Checked power/intercom/primary-backup feeds, monitored TOC signals, isolated a monitor-feed optical transmitter fault.
  2. NOI-Pre Problem Bank (Matiji, Jul–Oct 2024): Volunteer Problem Tester — created test cases and verified solution correctness for CCF-collaborated informatics problem bank.
- Projects:
  1. NoteLLM (notellm.au1bhi.com, Undergraduate Thesis): FastAPI + async SQLAlchemy + PostgreSQL + pgvector RAG learning Q&A system with page-aware extraction, overlapping chunking, server-side citation validation, and source excerpt storage. On a single baseline run of 7 synthetic documents and 34 fixed questions (synthetic-set metrics, not general-domain accuracy): 100% source-level Recall@5, 97.1% automatic citation-to-source match, 339 ms mean retrieval latency.
  2. ETIPlus (Mar–Apr 2025): Python/Flask + PostgreSQL + MongoDB community governance & WeChat group management backend.
  3. Collegiate Contest Coordination & DOMjudge Operations (2025–2026): Co-organized school-level ACM contests (including 2026 QUIE ACM contest, 14 problems A–N) and deployed/maintained DOMjudge judging infrastructure.
  4. Privacy-Oriented Personal Network Management System: Cloudflare Workers subscription/routing service + Python VPS IPv6/WARP automation + CrowdSec defense.
- Competitive Programming & Awards:
  - WorldQuant Challenge (Nov 2026): Gold Level.
  - 2026 CCPC National Invitational (Fujian) / 13th Fujian Provincial Contest: First Blood on Problem A.
  - Codeforces handle: Au1Bhi.
- Contact: admin@au1bhi.com | GitHub: github.com/au1bhi | LinkedIn: linkedin.com/in/lizhong-hu-686b9b34a.`;

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : "https://au1bhi.com";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function jsonResponse(request, data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(request),
      ...extraHeaders,
    },
  });
}

async function fetchCodeforcesSnapshot() {
  const [infoRes, ratingRes, statusRes] = await Promise.all([
    fetch(`https://codeforces.com/api/user.info?handles=${CF_HANDLE}`, { cf: { cacheTtl: 300 } }),
    fetch(`https://codeforces.com/api/user.rating?handle=${CF_HANDLE}`, { cf: { cacheTtl: 300 } }),
    fetch(`https://codeforces.com/api/user.status?handle=${CF_HANDLE}&from=1&count=1000`, { cf: { cacheTtl: 300 } }),
  ]);
  if (!infoRes.ok || !ratingRes.ok || !statusRes.ok) {
    throw new Error(`Codeforces upstream HTTP ${infoRes.status}/${ratingRes.status}/${statusRes.status}`);
  }
  const [infoJson, ratingJson, statusJson] = await Promise.all([
    infoRes.json(),
    ratingRes.json(),
    statusRes.json(),
  ]);
  if (infoJson.status !== "OK" || ratingJson.status !== "OK" || statusJson.status !== "OK") {
    throw new Error("Codeforces API non-OK payload");
  }
  const submissions = (statusJson.result || []).map((s) => ({
    id: s.id,
    creationTimeSeconds: s.creationTimeSeconds,
    verdict: s.verdict,
    programmingLanguage: s.programmingLanguage,
    problem: s.problem
      ? {
          contestId: s.problem.contestId,
          index: s.problem.index,
          name: s.problem.name,
          rating: s.problem.rating,
          tags: s.problem.tags,
        }
      : null,
  }));
  return {
    user: infoJson.result?.[0] || null,
    ratings: ratingJson.result || [],
    submissions,
    fetchedAt: new Date().toISOString(),
  };
}

async function handleCfStats(request, env, ctx) {
  const cached = await env.KV.get(CF_KV_KEY, "json");
  if (cached && cached.fetchedAt) {
    const ageMs = Date.now() - Date.parse(cached.fetchedAt);
    if (ageMs < 35 * 60_000) {
      return jsonResponse(request, { ...cached, source: "kv" }, 200, {
        "Cache-Control": "public, max-age=300",
      });
    }
    ctx.waitUntil(
      fetchCodeforcesSnapshot()
        .then((snap) => env.KV.put(CF_KV_KEY, JSON.stringify(snap), { expirationTtl: 86400 }))
        .catch(() => {})
    );
    return jsonResponse(request, { ...cached, source: "kv-stale" }, 200, {
      "Cache-Control": "public, max-age=120",
    });
  }
  const fresh = await fetchCodeforcesSnapshot();
  ctx.waitUntil(env.KV.put(CF_KV_KEY, JSON.stringify(fresh), { expirationTtl: 86400 }));
  return jsonResponse(request, { ...fresh, source: "live" }, 200, {
    "Cache-Control": "public, max-age=300",
  });
}

async function handleStatusProxy(request, env, ctx) {
  const cached = await env.KV.get(STATUS_KV_KEY, "json");
  if (cached && cached.cachedAt && Date.now() - cached.cachedAt < 120_000) {
    return jsonResponse(request, cached.payload, 200, { "X-Status-Cache": "HIT" });
  }
  try {
    const res = await fetch(STATUS_ORIGIN, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`Origin HTTP ${res.status}`);
    const payload = await res.json();
    ctx.waitUntil(
      env.KV.put(STATUS_KV_KEY, JSON.stringify({ cachedAt: Date.now(), payload }), {
        expirationTtl: 3600,
      })
    );
    return jsonResponse(request, payload, 200, { "X-Status-Cache": "MISS" });
  } catch (err) {
    if (cached?.payload) {
      return jsonResponse(request, cached.payload, 200, { "X-Status-Cache": "STALE" });
    }
    return jsonResponse(request, { error: "Status origin unavailable" }, 502);
  }
}

async function handleMetricsGet(request, env) {
  const { results } = await env.DB.prepare(
    "SELECT key, count FROM counters WHERE key IN ('pv:total', 'dl:cv_zh', 'dl:cv_en')"
  ).all();
  const map = Object.fromEntries((results || []).map((r) => [r.key, r.count]));
  return jsonResponse(request, {
    views: map["pv:total"] || 0,
    cv_zh: map["dl:cv_zh"] || 0,
    cv_en: map["dl:cv_en"] || 0,
  });
}

async function handleMetricsHit(request, env) {
  const body = await request.json().catch(() => ({}));
  const allowed = new Set(["pv:total", "dl:cv_zh", "dl:cv_en"]);
  const key = allowed.has(body.key) ? body.key : "pv:total";
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO counters (key, count, updated_at) VALUES (?1, 1, ?2) ON CONFLICT(key) DO UPDATE SET count = count + 1, updated_at = ?2"
  )
    .bind(key, now)
    .run();
  return handleMetricsGet(request, env);
}

async function handleAsk(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const rlKey = `rl:ask:${ip}:${new Date().toISOString().slice(0, 13)}`;
  const used = Number((await env.KV.get(rlKey)) || "0");
  if (used >= 20) {
    return jsonResponse(request, { error: "Rate limit exceeded (20/hour). Please try later." }, 429);
  }

  const body = await request.json().catch(() => ({}));
  const question = String(body.question || "").trim();
  if (!question || question.length > 300) {
    return jsonResponse(request, { error: "Question must be 1–300 characters." }, 400);
  }

  await env.KV.put(rlKey, String(used + 1), { expirationTtl: 3600 });
  try {
    const model = "@cf/meta/llama-3.1-8b-instruct-fast";
    const aiRes = await env.AI.run(model, {
      messages: [
        { role: "system", content: CV_GROUNDING_PROMPT },
        { role: "user", content: question },
      ],
      max_tokens: 380,
      temperature: 0.2,
    });
    return jsonResponse(request, {
      answer: aiRes?.response || "",
      model,
    });
  } catch (err) {
    return jsonResponse(request, { error: String(err?.message || err) }, 502);
  }
}

async function handleContact(request, env) {
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || "").trim().slice(0, 80);
  const contact = String(body.contact || "").trim().slice(0, 120);
  const message = String(body.message || "").trim().slice(0, 1200);
  const lang = String(body.lang || "en").slice(0, 10);
  const token = String(body.token || "");

  if (!name || !message) {
    return jsonResponse(request, { error: "Name and message are required." }, 400);
  }
  if (!token) {
    return jsonResponse(request, { error: "Turnstile verification required." }, 400);
  }

  const form = new URLSearchParams();
  form.set("secret", env.TURNSTILE_SECRET || "");
  form.set("response", token);
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) form.set("remoteip", ip);

  const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form,
  });
  const verifyJson = await verifyRes.json();
  if (!verifyJson.success) {
    return jsonResponse(request, { error: "Turnstile verification failed." }, 403);
  }

  const colo = request.cf?.colo || "UNK";
  await env.DB.prepare(
    "INSERT INTO messages (name, contact, message, lang, colo, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
  )
    .bind(name, contact, message, lang, colo, new Date().toISOString())
    .run();

  return jsonResponse(request, { ok: true });
}

function r2FallbackRedirect(key) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: `https://au1bhi.com/files/${encodeURIComponent(key)}`,
      "Cache-Control": "no-store",
      "X-R2-Guard": "SHUTOFF-FALLBACK",
    },
  });
}

async function handleR2Files(request, env, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const url = new URL(request.url);
  let key;
  try {
    key = decodeURIComponent(url.pathname.slice(1));
  } catch {
    return new Response("Bad Request", { status: 400 });
  }
  if (!ALLOWED_R2_FILES.has(key)) {
    return new Response("Not Found", { status: 404 });
  }

  const cacheReq = new Request(`https://files.au1bhi.com/${encodeURIComponent(key)}`, { method: "GET" });
  const cachedRes = await caches.default.match(cacheReq);
  if (cachedRes) {
    const headers = new Headers(cachedRes.headers);
    headers.set("X-R2-Guard", "EDGE-CACHE-HIT");
    return new Response(request.method === "HEAD" ? null : cachedRes.body, {
      status: cachedRes.status,
      headers,
    });
  }

  const month = new Date().toISOString().slice(0, 7);
  const kvKey = `r2:reads:${month}`;
  let reads = 0;
  try {
    reads = Number((await env.KV.get(kvKey)) || "0");
  } catch {
    return r2FallbackRedirect(key);
  }
  if (Number.isNaN(reads) || reads >= R2_MONTHLY_READ_CAP) {
    return r2FallbackRedirect(key);
  }

  const obj = await env.FILES.get(key);
  if (!obj) {
    return r2FallbackRedirect(key);
  }

  ctx.waitUntil(env.KV.put(kvKey, String(reads + 1), { expirationTtl: 40 * 86400 }).catch(() => {}));

  const headers = new Headers();
  headers.set("Content-Type", obj.httpMetadata?.contentType || "application/pdf");
  headers.set("Cache-Control", "public, max-age=2592000, immutable");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-R2-Guard", "OK");
  headers.set("X-R2-Month-Reads", `${reads + 1}/${R2_MONTHLY_READ_CAP}`);
  if (obj.httpEtag) headers.set("ETag", obj.httpEtag);
  headers.set("Content-Length", String(obj.size));

  const fullRes = new Response(obj.body, { status: 200, headers });
  ctx.waitUntil(caches.default.put(cacheReq, fullRes.clone()).catch(() => {}));
  if (request.method === "HEAD") {
    return new Response(null, { status: 200, headers });
  }
  return fullRes;
}

async function handleR2GuardStatus(request, env) {
  const month = new Date().toISOString().slice(0, 7);
  const reads = Number((await env.KV.get(`r2:reads:${month}`).catch(() => "0")) || "0");
  return jsonResponse(request, {
    month,
    r2_origin_reads: reads,
    cap: R2_MONTHLY_READ_CAP,
    free_tier_class_b: 10000000,
    shutoff_active: reads >= R2_MONTHLY_READ_CAP,
    fallback_origin: "https://au1bhi.com/files/",
    allowed_files: [...ALLOWED_R2_FILES],
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname === "files.au1bhi.com") {
      return handleR2Files(request, env, ctx);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }
    const path = url.pathname;

    if (request.method === "GET" && path === "/api/edge") {
      const cf = request.cf || {};
      return jsonResponse(request, {
        colo: cf.colo || "UNK",
        country: cf.country || "",
        city: cf.city || "",
        httpProtocol: cf.httpProtocol || "",
        tlsVersion: cf.tlsVersion || "",
        asOrganization: cf.asOrganization || "",
        ts: new Date().toISOString(),
      });
    }
    if (request.method === "GET" && path === "/api/cf-stats") {
      return handleCfStats(request, env, ctx);
    }
    if (request.method === "GET" && path === "/api/status-proxy") {
      return handleStatusProxy(request, env, ctx);
    }
    if (request.method === "GET" && path === "/api/metrics") {
      return handleMetricsGet(request, env);
    }
    if (request.method === "POST" && path === "/api/metrics/hit") {
      return handleMetricsHit(request, env);
    }
    if (request.method === "POST" && path === "/api/ask") {
      return handleAsk(request, env);
    }
    if (request.method === "POST" && path === "/api/contact") {
      return handleContact(request, env);
    }
    if (request.method === "GET" && path === "/api/r2-guard") {
      return handleR2GuardStatus(request, env);
    }
    return jsonResponse(request, { error: "Not found" }, 404);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      fetchCodeforcesSnapshot()
        .then((snap) => env.KV.put(CF_KV_KEY, JSON.stringify(snap), { expirationTtl: 86400 }))
        .catch(() => {})
    );
  },
};
