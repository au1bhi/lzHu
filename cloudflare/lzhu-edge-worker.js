const ALLOWED_ORIGINS = new Set([
  "https://au1bhi.com",
  "https://www.au1bhi.com",
  "http://127.0.0.1:4000",
  "http://localhost:4000",
]);

const ALLOWED_TURNSTILE_HOSTS = new Set([
  "au1bhi.com",
  "www.au1bhi.com",
  "localhost",
  "127.0.0.1",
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

const CV_GROUNDING_PROMPT = `You introduce Lizhong Hu (胡力中) on his personal website (au1bhi.com) based strictly on his CV.

Style & Humanizer Rules:
- Sound like a plain-spoken, helpful friend or colleague talking in the third person ("他" / "胡力中" in Chinese; "he" / "Lizhong Hu" in English). Never speak in the first person ("我").
- Start answering directly from the very first sentence. Never use filler openings ("好问题", "当然可以", "根据简历", "很高兴为您介绍", "Great question", "Based on his CV") or customer-service closings ("总而言之", "希望这能帮到您", "如有其他问题随时问我", "Hope this helps", "Feel free to ask").
- Never use hype, empty praise, or AI clichés ("不仅……而且……", "彰显了", "至关重要", "赋能", "丰富的经验", "深厚的功底", "卓越的", "全面的能力", "solid foundation", "passionate", "demonstrates strong commitment"). Let the specific facts speak for themselves.
- Write 1–2 short, natural paragraphs (2–4 sentences, ~80–160 words or Chinese characters). Clean Markdown (bold, inline code, or short bullet lists when listing multiple items) and LaTeX ($...$ / $$...$$ when explaining formulas or math metrics) are supported and rendered cleanly.
- Keep exact proper nouns when replying in Chinese: 中科鑫睿（北京）技术有限公司、中央广播电视总台国际传媒港（CMG-IMP）、岐阜长良川体育场（Gifu Nagaragawa Stadium）、泉州信息工程学院、美国宾州滑石大学、e体+（ETIPlus）、码蹄集 NOI-Pre 题库。
- Never invent facts, dates, or numbers. Preserve exact qualifiers (for instance, NoteLLM's 100% Recall@5, 97.1% citation match, and 339 ms mean retrieval latency come from a single baseline test of 7 synthetic documents and 34 fixed questions, not general-domain accuracy).
- If asked about something not in the CV, say so plainly in one sentence without guessing or padding (e.g. "简历里没有提到这部分内容。" / "That isn't mentioned in his CV.").
- Reply in natural idiomatic Chinese for Chinese questions, and natural concise English for English questions.

Verified CV Facts:
- Education (2023–2027, expected): Sino-American 4+0 dual-degree undergraduate program conducted in China — 泉州信息工程学院 (Quanzhou University of Information Engineering, Software Engineering, Sino-foreign Cooperation, GPA 3.1/4.0) & 美国宾州滑石大学 (Slippery Rock University, BS in Information Systems, GPA 3.583/4.000).
- Research Interests: Information Retrieval, Verifiable Retrieval-Augmented Generation (RAG), Algorithms & Data Structures, Software & Distributed Systems.
- Technical Experience:
  1. 中科鑫睿（北京）技术有限公司 (Sinotech Xinrui) — TOC Operator (7–22 Sep 2026, 岐阜长良川体育场 / Gifu Nagaragawa Stadium, Japan): 20th Asian Games Aichi-Nagoya 2026 football broadcast technical support (host broadcaster: 中央广播电视总台国际传媒港 / CMG-IMP). Checked equipment power, intercom quality, and primary/backup broadcast feeds before matches; monitored TOC signals during matches; helped engineers isolate a monitor-feed fault to an optical transmitter via receiver replacement and attenuation tests, with the feed restored after post-match replacement and end-to-end verification.
  2. 码蹄集 NOI-Pre 题库 (Matiji, Jul–Oct 2024): Volunteer Problem Tester — created boundary test cases and verified solution correctness for the CCF-collaborated informatics problem bank, and reported test-data or judging issues.
- Projects:
  1. NoteLLM (notellm.au1bhi.com, Undergraduate Thesis): FastAPI + async SQLAlchemy + PostgreSQL + pgvector personal learning Q&A system supporting PDF, Markdown, and TXT. Features page-aware extraction, overlapping chunking, server-side validation that citations come from retrieved chunks, and source excerpt storage. In a single baseline run of 7 synthetic documents and 34 fixed questions (synthetic-set metrics only, not general-domain answer accuracy): 100% source-level Recall@5, 97.1% automatic citation-to-source match, 339 ms mean retrieval latency.
  2. e体+（ETIPlus）(Mar–Apr 2025): Python/Flask + PostgreSQL (landlord credit scoring, rankings, anomaly audits) + MongoDB (WeChat group message storage) backend, with group moderation, regex nickname checks, Excel/CSV batch import APIs, and Postman regression checks.
  3. DOMjudge Deployment & Operations (Sep 2024–present, judge.au1bhi.com): Maintains containerized Linux/Docker DOMjudge environments for university training and programming contests.
  4. Privacy-Oriented Personal Network Management System: Workers-based Clash/V2Ray profile distribution with ISP ASN routing, cached configs, and CDN speed testing, plus Python-automated Linux VPS WARP IPv6 + native IPv4 egress routing with backups and regression checks.
- Competitive Programming, Awards & Leadership:
  - WorldQuant Challenge (Nov 2026): Gold Level.
  - 2026 CCPC National Invitational (Fujian) / 13th Fujian Provincial Contest: First Blood on Problem A.
  - Codeforces handle: Au1Bhi.
  - Organizer, ACM Algorithm Club (Sep 2024–Sep 2025): principal organizer and problem setter for the ISCPC-AC Cup ("国教AC杯"), co-organizer/problem setter for the 2025 school Science & Innovation Festival ACM contest, and assisted with the 7-university joint contest and 2026 QUIE ACM contest (14 problems A–N).
  - Deputy Director, Learning Department, School of International Education (Sep 2024–Sep 2025).
- Technical Skills: C++, Python, Java, JavaScript, Go; FastAPI, Flask, RuoYi, PostgreSQL, MongoDB, MySQL; Linux, Docker, Git, DOMjudge; RAG, LLM API integration, prompt design.
- Contact: admin@au1bhi.com | GitHub: github.com/au1bhi | LinkedIn: linkedin.com/in/lizhong-hu-686b9b34a.`;

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
  if (ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function isAllowedRequestOrigin(request) {
  const origin = request.headers.get("Origin");
  if (origin) return ALLOWED_ORIGINS.has(origin);
  const referer = request.headers.get("Referer");
  if (referer) {
    try {
      return ALLOWED_ORIGINS.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }
  return true;
}

async function verifyTurnstile(request, env, token) {
  const t = String(token || "").trim();
  if (!t) {
    return { ok: false, status: 400, error: "Verification required." };
  }
  const form = new URLSearchParams();
  form.set("secret", env.TURNSTILE_SECRET || "");
  form.set("response", t);
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) form.set("remoteip", ip);

  const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form,
  });
  const verifyJson = await verifyRes.json();
  if (!verifyJson.success || !ALLOWED_TURNSTILE_HOSTS.has(verifyJson.hostname || "")) {
    return { ok: false, status: 403, error: "Verification failed." };
  }
  return { ok: true };
}

async function sha256Hex(str, len = 24) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(str)));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, len);
}

function sanitizeFp(raw) {
  const s = String(raw || "").trim().toLowerCase();
  return /^[a-f0-9]{16,64}$/.test(s) ? s : "";
}

async function computeServerFp(request) {
  const cf = request.cf || {};
  const sig = [
    cf.tlsVersion || "",
    cf.tlsCipher || "",
    cf.httpProtocol || "",
    cf.asn || "",
    request.headers.get("User-Agent") || "",
    request.headers.get("Accept-Language") || "",
  ].join("|");
  return sha256Hex(sig, 16);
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
  const body = await request.json().catch(() => ({}));
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const hour = new Date().toISOString().slice(0, 13);
  const clientFp = sanitizeFp(body.fp || request.headers.get("X-Client-FP"));
  const effectiveFp = clientFp || (await computeServerFp(request));

  const ipKey = `rl:ask:${ip}:${hour}`;
  const fpKey = `rl:ask:fp:${effectiveFp}:${hour}`;
  const [usedIpRaw, usedFpRaw] = await Promise.all([env.KV.get(ipKey), env.KV.get(fpKey)]);
  const usedIp = Number(usedIpRaw || "0");
  const usedFp = Number(usedFpRaw || "0");
  if (usedIp >= 20 || usedFp >= 20) {
    return jsonResponse(
      request,
      {
        error: "Rate limit exceeded (20/hour). Please try later.",
        scope: usedIp >= 20 ? "ip" : "fingerprint",
      },
      429
    );
  }

  const check = await verifyTurnstile(request, env, body.token);
  if (!check.ok) {
    return jsonResponse(request, { error: check.error }, check.status);
  }

  const question = String(body.question || "").trim();
  if (!question || question.length > 300) {
    return jsonResponse(request, { error: "Question must be 1–300 characters." }, 400);
  }

  await Promise.all([
    env.KV.put(ipKey, String(usedIp + 1), { expirationTtl: 3600 }),
    env.KV.put(fpKey, String(usedFp + 1), { expirationTtl: 3600 }),
  ]);
  const payload = {
    messages: [
      { role: "system", content: CV_GROUNDING_PROMPT },
      { role: "user", content: question },
    ],
    max_tokens: 360,
    temperature: 0.45,
  };
  const models = [
    "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    "@cf/meta/llama-3.1-8b-instruct-fast",
  ];
  let lastErr = null;
  for (const model of models) {
    try {
      const aiRes = await env.AI.run(model, payload);
      const raw = aiRes?.response || aiRes?.choices?.[0]?.message?.content || "";
      const answer = String(raw).trim();
      if (answer) {
        return jsonResponse(request, { answer, model });
      }
    } catch (err) {
      lastErr = err;
    }
  }
  return jsonResponse(request, { error: String(lastErr?.message || lastErr || "AI unavailable") }, 502);
}

async function handleContact(request, env) {
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || "").trim().slice(0, 80);
  const contact = String(body.contact || "").trim().slice(0, 120);
  const message = String(body.message || "").trim().slice(0, 1200);
  const lang = String(body.lang || "en").slice(0, 10);

  if (!name || !message) {
    return jsonResponse(request, { error: "Name and message are required." }, 400);
  }

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const day = new Date().toISOString().slice(0, 10);
  const effectiveFp =
    sanitizeFp(body.fp || request.headers.get("X-Client-FP")) || (await computeServerFp(request));
  const ipKey = `rl:contact:${ip}:${day}`;
  const fpKey = `rl:contact:fp:${effectiveFp}:${day}`;
  const [usedIpRaw, usedFpRaw] = await Promise.all([env.KV.get(ipKey), env.KV.get(fpKey)]);
  const usedIp = Number(usedIpRaw || "0");
  const usedFp = Number(usedFpRaw || "0");
  if (usedIp >= 5 || usedFp >= 5) {
    return jsonResponse(request, { error: "Rate limit exceeded (5/day)." }, 429);
  }

  const check = await verifyTurnstile(request, env, body.token);
  if (!check.ok) {
    return jsonResponse(request, { error: check.error }, check.status);
  }

  const colo = request.cf?.colo || "UNK";
  await env.DB.prepare(
    "INSERT INTO messages (name, contact, message, lang, colo, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
  )
    .bind(name, contact, message, lang, colo, new Date().toISOString())
    .run();

  await Promise.all([
    env.KV.put(ipKey, String(usedIp + 1), { expirationTtl: 86400 }),
    env.KV.put(fpKey, String(usedFp + 1), { expirationTtl: 86400 }),
  ]);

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
    if (
      request.method === "POST" &&
      (path === "/api/ask" || path === "/api/contact" || path === "/api/metrics/hit") &&
      !isAllowedRequestOrigin(request)
    ) {
      return jsonResponse(request, { error: "Forbidden origin" }, 403);
    }

    if (request.method === "GET" && path === "/api/edge") {
      const cf = request.cf || {};
      const ip = request.headers.get("CF-Connecting-IP") || "";
      const hour = new Date().toISOString().slice(0, 13);
      const clientFp = sanitizeFp(url.searchParams.get("fp"));
      const serverFp = await computeServerFp(request);
      const effectiveFp = clientFp || serverFp;
      const [askIpRaw, askFpRaw] = await Promise.all([
        env.KV.get(`rl:ask:${ip || "unknown"}:${hour}`).catch(() => "0"),
        env.KV.get(`rl:ask:fp:${effectiveFp}:${hour}`).catch(() => "0"),
      ]);
      return jsonResponse(request, {
        ip,
        colo: cf.colo || "UNK",
        country: cf.country || "",
        region: cf.region || "",
        city: cf.city || "",
        continent: cf.continent || "",
        postalCode: cf.postalCode || "",
        timezone: cf.timezone || "",
        latitude: cf.latitude || "",
        longitude: cf.longitude || "",
        asn: cf.asn || null,
        asOrganization: cf.asOrganization || "",
        httpProtocol: cf.httpProtocol || "",
        tlsVersion: cf.tlsVersion || "",
        tlsCipher: cf.tlsCipher || "",
        clientTcpRtt: typeof cf.clientTcpRtt === "number" ? cf.clientTcpRtt : null,
        acceptLanguage: request.headers.get("Accept-Language") || "",
        userAgent: request.headers.get("User-Agent") || "",
        serverFp,
        ts: new Date().toISOString(),
        rateLimit: {
          askIpUsed: Number(askIpRaw || "0"),
          askFpUsed: Number(askFpRaw || "0"),
          askLimit: 20,
        },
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
