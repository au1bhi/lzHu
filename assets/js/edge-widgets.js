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
      `Cloudflare D1 metrics: ${m.views} site views · ${m.cv_en} EN CV / ${m.cv_zh} ZH CV downloads`,
      `Cloudflare D1 匿名统计：全站访问 ${m.views} 次 · 中文简历下载 ${m.cv_zh} 次 · 英文简历下载 ${m.cv_en} 次`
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
      title.textContent = L('Your Cloudflare Edge Connection', '当前访客 Cloudflare 边缘节点');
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

  // 3. CV AI Q&A Assistant (Workers AI)
  const initCvAi = () => {
    const box = document.getElementById('cv-ai-box');
    if (!box) return;
    const form = box.querySelector('form');
    const input = box.querySelector('input[name="question"]');
    const btn = box.querySelector('button[type="submit"]');
    const ansEl = box.querySelector('.edge-answer');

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
      ansEl.textContent = L('Thinking via Cloudflare Workers AI…', '正在通过 Cloudflare Workers AI 检索简历并回答…');
      try {
        const res = await fetch(`${API_BASE}/ask`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        ansEl.textContent = data.answer || L('No response.', '暂无回答。');
      } catch (err) {
        ansEl.textContent = L(`Request failed: ${err.message}`, `请求失败：${err.message}`);
      } finally {
        btn.disabled = false;
      }
    });
  };

  // 4. Turnstile-protected Contact Form (D1 messages)
  const initContact = () => {
    const box = document.getElementById('cv-contact-box');
    if (!box) return;
    const form = box.querySelector('form');
    const widgetHost = box.querySelector('.cf-turnstile-host');
    const statusEl = box.querySelector('.edge-status');
    const btn = box.querySelector('button[type="submit"]');
    let widgetId = null;
    let turnstileLoading = false;

    const ensureTurnstile = () => {
      if (!TURNSTILE_SITEKEY || !widgetHost || widgetId !== null || turnstileLoading) return;
      turnstileLoading = true;
      window.__onTurnstileLoad = () => {
        if (window.turnstile && widgetId === null) {
          widgetId = window.turnstile.render(widgetHost, {
            sitekey: TURNSTILE_SITEKEY,
            theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
          });
        }
      };
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=__onTurnstileLoad&render=explicit';
      s.async = true;
      s.defer = true;
      document.head.appendChild(s);
    };

    form.addEventListener('focusin', ensureTurnstile, { once: true });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      ensureTurnstile();
      const token = window.turnstile && widgetId !== null ? window.turnstile.getResponse(widgetId) : '';
      if (!token) {
        statusEl.textContent = L('Please complete the Turnstile verification first.', '请先完成下方人机校验再发送。');
        return;
      }
      const fd = new FormData(form);
      btn.disabled = true;
      statusEl.textContent = L('Sending…', '正在发送…');
      try {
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
        statusEl.textContent = L('Message saved to Cloudflare D1. Thank you!', '留言已保存至 Cloudflare D1，感谢联系！');
        form.reset();
        if (window.turnstile && widgetId !== null) window.turnstile.reset(widgetId);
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
