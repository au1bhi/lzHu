(() => {
  'use strict';

  const API_BASE = 'https://au1bhi.com/api';
  const zh = (document.documentElement.lang || '').startsWith('zh');
  const L = (en, cn) => (zh ? cn : en);
  const scriptEl = document.currentScript;
  const TURNSTILE_SITEKEY = scriptEl?.dataset?.turnstileSitekey || '';

  // 1. Anonymous Metrics (D1 counters) + CV PDF Download Tracking
  const renderMetrics = (m) => {
    const el = document.getElementById('edge-metrics-line');
    if (!el || !m) return;
    el.textContent = L(
      `Site stats: ${m.views} views · ${m.cv_en} EN / ${m.cv_zh} ZH CV downloads`,
      `全站访问 ${m.views} 次 · 简历下载：中文 ${m.cv_zh} / 英文 ${m.cv_en}`
    );
  };

  const initMetrics = async () => {
    const el = document.getElementById('edge-metrics-line');
    if (el) {
      const hitKey = sessionStorage.getItem('edge_pv_counted') ? null : 'pv:total';
      try {
        const res = hitKey
          ? await fetch(`${API_BASE}/metrics/hit`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ key: hitKey }),
            })
          : await fetch(`${API_BASE}/metrics`);
        if (res.ok) {
          if (hitKey) sessionStorage.setItem('edge_pv_counted', '1');
          renderMetrics(await res.json());
        }
      } catch (_) {}
    }

    document.querySelectorAll('a[data-dl-key]').forEach((link) => {
      link.addEventListener('click', () => {
        const key = link.dataset.dlKey;
        if (!key) return;
        const payload = JSON.stringify({ key });
        if (navigator.sendBeacon) {
          navigator.sendBeacon(`${API_BASE}/metrics/hit`, new Blob([payload], { type: 'application/json' }));
        } else {
          fetch(`${API_BASE}/metrics/hit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true,
          }).catch(() => {});
        }
      });
    });
  };

  // 2. Edge Trace Card on /status/ and /zh/status/
  const initEdgeTrace = async () => {
    const box = document.getElementById('cf-edge-trace');
    if (!box) return;
    const t0 = performance.now();
    try {
      const res = await fetch(`${API_BASE}/edge`, { cache: 'no-store' });
      if (!res.ok) throw new Error(res.status);
      const data = await res.json();
      const rtt = Math.round(performance.now() - t0);
      box.innerHTML = '';
      const head = document.createElement('div');
      head.className = 'edge-card__head';
      const title = document.createElement('h3');
      title.className = 'edge-card__title';
      title.textContent = L('Current Connection', '当前连接信息');
      const meta = document.createElement('span');
      meta.className = 'edge-card__meta';
      meta.textContent = `${rtt} ms RTT`;
      head.append(title, meta);

      const grid = document.createElement('div');
      grid.className = 'edge-trace-grid';
      const items = [
        [L('Edge PoP', '命中机房'), data.colo || '—'],
        [L('Region', '访客区域'), [data.city, data.country].filter(Boolean).join(', ') || '—'],
        [L('Protocol', '传输协议'), `${data.httpProtocol || '—'} · ${data.tlsVersion || '—'}`],
        [L('Network', '接入网络'), data.asOrganization || '—'],
      ];
      items.forEach(([label, val]) => {
        const item = document.createElement('div');
        item.className = 'edge-trace-item';
        const sp = document.createElement('span');
        sp.textContent = label;
        const st = document.createElement('strong');
        st.textContent = val;
        item.append(sp, st);
        grid.appendChild(item);
      });
      box.append(head, grid);
    } catch (_) {
      box.textContent = L('Edge trace unavailable.', '暂无法获取当前边缘节点信息。');
    }
  };

  // 3. Safe Markdown + LaTeX (KaTeX) Renderer & Invisible Turnstile
  const escapeHtml = (s) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeHref = (url) => {
    const u = String(url || '').trim();
    return /^(https?:\/\/|mailto:)/i.test(u) ? u : '#';
  };

  const renderInlineMd = (escaped) =>
    escaped
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => `<a href="${escapeHtml(safeHref(url))}" target="_blank" rel="noopener noreferrer">${label}</a>`)
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');

  const markdownToHtml = (raw) => {
    const codeBlocks = [];
    const mathBlocks = [];
    let src = String(raw || '').replace(/\r\n?/g, '\n');

    src = src.replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code) => {
      const idx = codeBlocks.length;
      codeBlocks.push(`<pre><code>${escapeHtml(code.replace(/\n$/, ''))}</code></pre>`);
      return `\u0000CB${idx}\u0000`;
    });

    const stashMath = (m) => {
      const idx = mathBlocks.length;
      mathBlocks.push(escapeHtml(m));
      return `\u0000MB${idx}\u0000`;
    };
    src = src
      .replace(/\$\$[\s\S]*?\$\$/g, stashMath)
      .replace(/\\\[[\s\S]*?\\\]/g, stashMath)
      .replace(/\\\([\s\S]*?\\\)/g, stashMath)
      .replace(/\$(?!\s)([^$\n]+?)(?<!\s)\$/g, stashMath);

    const lines = escapeHtml(src).split('\n');
    const out = [];
    let listTag = null;
    const closeList = () => {
      if (listTag) {
        out.push(`</${listTag}>`);
        listTag = null;
      }
    };

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        closeList();
        continue;
      }
      if (/^\u0000CB\d+\u0000$/.test(trimmed)) {
        closeList();
        out.push(trimmed);
        continue;
      }
      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        closeList();
        const level = Math.min(4, Math.max(3, hMatch[1].length + 1));
        out.push(`<h${level}>${renderInlineMd(hMatch[2])}</h${level}>`);
        continue;
      }
      const bqMatch = trimmed.match(/^&gt;\s?(.*)$/);
      if (bqMatch) {
        closeList();
        out.push(`<blockquote><p>${renderInlineMd(bqMatch[1])}</p></blockquote>`);
        continue;
      }
      const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
      if (ulMatch) {
        if (listTag !== 'ul') {
          closeList();
          listTag = 'ul';
          out.push('<ul>');
        }
        out.push(`<li>${renderInlineMd(ulMatch[1])}</li>`);
        continue;
      }
      const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
      if (olMatch) {
        if (listTag !== 'ol') {
          closeList();
          listTag = 'ol';
          out.push('<ol>');
        }
        out.push(`<li>${renderInlineMd(olMatch[1])}</li>`);
        continue;
      }
      closeList();
      out.push(`<p>${renderInlineMd(trimmed)}</p>`);
    }
    closeList();

    return out
      .join('\n')
      .replace(/\u0000CB(\d+)\u0000/g, (_, i) => codeBlocks[Number(i)] || '')
      .replace(/\u0000MB(\d+)\u0000/g, (_, i) => mathBlocks[Number(i)] || '');
  };

  let katexReadyPromise = null;
  const loadScript = (src) =>
    new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });

  const ensureKatex = () => {
    if (window.renderMathInElement) return Promise.resolve();
    if (katexReadyPromise) return katexReadyPromise;
    const base = 'https://cdn.jsdelivr.net/npm/katex@0.16.21/dist';
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `${base}/katex.min.css`;
    document.head.appendChild(link);
    katexReadyPromise = loadScript(`${base}/katex.min.js`).then(() =>
      loadScript(`${base}/contrib/auto-render.min.js`)
    );
    return katexReadyPromise;
  };

  const renderRichAnswer = async (el, text) => {
    el.innerHTML = markdownToHtml(text);
    if (/(\$|\\\(|\\\[)/.test(text)) {
      try {
        await ensureKatex();
        if (window.renderMathInElement) {
          window.renderMathInElement(el, {
            delimiters: [
              { left: '$$', right: '$$', display: true },
              { left: '\\[', right: '\\]', display: true },
              { left: '$', right: '$', display: false },
              { left: '\\(', right: '\\)', display: false },
            ],
            throwOnError: false,
          });
        }
      } catch (_) {}
    }
  };

  let turnstileWidgetId = null;
  let turnstileInitPromise = null;
  let pendingResolve = null;
  let pendingReject = null;
  let turnstileUsed = false;

  const ensureInvisibleTurnstile = () => {
    if (!TURNSTILE_SITEKEY) return Promise.reject(new Error('Verification key missing.'));
    if (turnstileWidgetId !== null) return Promise.resolve(turnstileWidgetId);
    if (turnstileInitPromise) return turnstileInitPromise;

    turnstileInitPromise = new Promise((resolve, reject) => {
      const host = document.createElement('div');
      host.setAttribute('aria-hidden', 'true');
      host.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;pointer-events:none;opacity:0;';
      document.body.appendChild(host);

      window.__onTurnstileLoad = () => {
        if (!window.turnstile) {
          reject(new Error('Verification unavailable.'));
          return;
        }
        turnstileWidgetId = window.turnstile.render(host, {
          sitekey: TURNSTILE_SITEKEY,
          execution: 'execute',
          appearance: 'interaction-only',
          callback: (token) => {
            if (pendingResolve) {
              const r = pendingResolve;
              pendingResolve = null;
              pendingReject = null;
              r(token);
            }
          },
          'error-callback': () => {
            if (pendingReject) {
              const rj = pendingReject;
              pendingResolve = null;
              pendingReject = null;
              rj(new Error(L('Security check failed.', '安全校验未通过，请重试。')));
            }
          },
          'expired-callback': () => {
            turnstileUsed = true;
          },
        });
        resolve(turnstileWidgetId);
      };

      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=__onTurnstileLoad&render=explicit';
      s.async = true;
      s.defer = true;
      s.onerror = () => reject(new Error(L('Verification script failed to load.', '安全校验加载失败。')));
      document.head.appendChild(s);
    });
    return turnstileInitPromise;
  };

  const getTurnstileToken = async (action) => {
    const id = await ensureInvisibleTurnstile();
    if (turnstileUsed && window.turnstile) {
      window.turnstile.reset(id);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (pendingReject) {
          pendingResolve = null;
          pendingReject = null;
          reject(new Error(L('Verification timed out.', '安全校验超时，请重试。')));
        }
      }, 12000);
      pendingResolve = (t) => {
        clearTimeout(timer);
        turnstileUsed = true;
        resolve(t);
      };
      pendingReject = (err) => {
        clearTimeout(timer);
        turnstileUsed = true;
        reject(err);
      };
      window.turnstile.execute(id, { action });
    });
  };

  // 4. CV Q&A Assistant
  const initCvAi = () => {
    const box = document.getElementById('cv-ai-box');
    if (!box) return;
    const form = box.querySelector('form');
    const input = box.querySelector('input[name="question"]');
    const btn = box.querySelector('button[type="submit"]');
    const ansEl = box.querySelector('.edge-answer');

    form.addEventListener('focusin', () => ensureInvisibleTurnstile().catch(() => {}), { once: true });

    box.querySelectorAll('.edge-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        input.value = chip.textContent.trim();
        form.requestSubmit();
      });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      btn.disabled = true;
      ansEl.hidden = false;
      ansEl.textContent = L('Checking the CV…', '正在翻看简历，稍等一下…');
      try {
        const token = await getTurnstileToken('ask');
        const res = await fetch(`${API_BASE}/ask`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q, token }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        await renderRichAnswer(ansEl, data.answer || L('No response.', '暂无回答。'));
      } catch (err) {
        ansEl.textContent = L(`Could not answer right now: ${err.message}`, `暂时没能回答：${err.message}`);
      } finally {
        btn.disabled = false;
      }
    });
  };

  // 5. Contact Form (Invisible Turnstile)
  const initContact = () => {
    const box = document.getElementById('cv-contact-box');
    if (!box) return;
    const form = box.querySelector('form');
    const statusEl = box.querySelector('.edge-status');
    const btn = box.querySelector('button[type="submit"]');

    form.addEventListener('focusin', () => ensureInvisibleTurnstile().catch(() => {}), { once: true });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      btn.disabled = true;
      statusEl.textContent = L('Sending…', '正在发送…');
      try {
        const token = await getTurnstileToken('contact');
        const res = await fetch(`${API_BASE}/contact`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: fd.get('name'),
            contact: fd.get('contact'),
            message: fd.get('message'),
            lang: zh ? 'zh' : 'en',
            token,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        statusEl.textContent = L('Message sent. Thanks for reaching out!', '留言已收到，感谢联系！');
        form.reset();
      } catch (err) {
        statusEl.textContent = L(`Send failed: ${err.message}`, `发送失败：${err.message}`);
      } finally {
        btn.disabled = false;
      }
    });
  };

  initMetrics();
  initEdgeTrace();
  initCvAi();
  initContact();
})();
