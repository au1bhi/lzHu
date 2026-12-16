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

  // 2. Client Fingerprint + Multi-Route Outbound & Geek Telemetry Lab
  const sha256Client = async (input, len = 24) => {
    try {
      if (crypto && crypto.subtle) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(input)));
        return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, len);
      }
    } catch (_) {}
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    const s = String(input);
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    }
    return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).repeat(2).slice(0, len);
  };

  let fpPromise = null;
  const computeClientFingerprint = () => {
    if (fpPromise) return fpPromise;
    fpPromise = (async () => {
      // Canvas 2D
      let canvasHash = 'unavailable';
      try {
        const c = document.createElement('canvas');
        c.width = 240;
        c.height = 60;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#f4efe6';
          ctx.fillRect(0, 0, 240, 60);
          ctx.fillStyle = '#9a7b4f';
          ctx.fillRect(18, 12, 72, 22);
          ctx.font = '14px "Times New Roman", serif';
          ctx.fillStyle = '#1c1917';
          ctx.fillText('au1bhi.com·指纹Lab 987', 10, 32);
          ctx.font = '12px sans-serif';
          ctx.fillStyle = 'rgba(40, 90, 140, 0.75)';
          ctx.fillText('π≈3.14159 ⚡', 14, 50);
          ctx.beginPath();
          ctx.arc(205, 30, 16, 0, Math.PI * 2);
          ctx.strokeStyle = '#1c1917';
          ctx.stroke();
          canvasHash = await sha256Client(c.toDataURL(), 12);
        }
      } catch (_) {}

      // WebGL
      let webglVendor = '—';
      let webglRenderer = '—';
      let webglHash = 'unavailable';
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
        if (gl) {
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          webglVendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
          webglRenderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
          const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
          webglHash = await sha256Client(`${webglVendor}|${webglRenderer}|${maxTex}`, 12);
        }
      } catch (_) {}

      // OfflineAudioContext
      let audioHash = 'unavailable';
      try {
        const AudioCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (AudioCtx) {
          const actx = new AudioCtx(1, 4410, 44100);
          const osc = actx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = 10000;
          const comp = actx.createDynamicsCompressor();
          comp.threshold.value = -50;
          comp.knee.value = 40;
          comp.ratio.value = 12;
          comp.attack.value = 0;
          comp.release.value = 0.25;
          osc.connect(comp);
          comp.connect(actx.destination);
          osc.start(0);
          const rendered = await actx.startRendering();
          const ch = rendered.getChannelData(0);
          let acc = 0;
          for (let i = 450; i < 4000; i += 5) acc += Math.abs(ch[i]);
          audioHash = await sha256Client(acc.toFixed(12), 12);
        }
      } catch (_) {
        audioHash = 'blocked';
      }

      const tz = (() => {
        try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) { return ''; }
      })();
      const langs = Array.isArray(navigator.languages) ? navigator.languages.join(', ') : (navigator.language || '');
      const cores = navigator.hardwareConcurrency || null;
      const memory = navigator.deviceMemory || null;
      const scr = `${screen.width}×${screen.height}`;
      const vp = `${window.innerWidth}×${window.innerHeight}`;
      const dpr = window.devicePixelRatio || 1;
      const colorDepth = screen.colorDepth || 24;
      const touch = navigator.maxTouchPoints || 0;
      const platform = navigator.platform || '';
      const colorGamut = window.matchMedia?.('(color-gamut: p3)').matches ? 'Display-P3' : 'sRGB';
      const hdr = window.matchMedia?.('(dynamic-range: high)').matches ? 'HDR' : 'SDR';
      const colorScheme = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
      const netInfo = conn
        ? `${conn.effectiveType || '—'}${conn.downlink ? ` · ${conn.downlink} Mbps` : ''}${typeof conn.rtt === 'number' ? ` · ${conn.rtt} ms` : ''}${conn.saveData ? ' · SaveData' : ''}`
        : '—';

      const stableSig = [canvasHash, webglHash, audioHash, platform, cores || '', scr, dpr, tz, langs].join('|');
      const fp = await sha256Client(stableSig, 24);

      return {
        fp,
        canvasHash,
        webglVendor: String(webglVendor || '—'),
        webglRenderer: String(webglRenderer || '—'),
        webglHash,
        audioHash,
        tz,
        langs,
        cores,
        memory,
        scr,
        vp,
        dpr,
        colorDepth,
        touch,
        platform,
        colorGamut,
        hdr,
        colorScheme,
        netInfo,
        webdriver: Boolean(navigator.webdriver),
        cookies: Boolean(navigator.cookieEnabled),
        dnt: navigator.doNotTrack || '—',
        caps: {
          WebGPU: Boolean(navigator.gpu),
          WASM: typeof WebAssembly === 'object',
          SW: 'serviceWorker' in navigator,
          SAB: typeof SharedArrayBuffer !== 'undefined',
          WebRTC: typeof RTCPeerConnection !== 'undefined',
        },
      };
    })();
    return fpPromise;
  };

  const fetchJsonTimeout = async (url, ms = 5000) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    const t0 = performance.now();
    try {
      const res = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
      const rtt = Math.round(performance.now() - t0);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, data: await res.json(), rtt };
    } catch (err) {
      return { ok: false, error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || err), rtt: null };
    } finally {
      clearTimeout(timer);
    }
  };

  const probeWebRTC = () =>
    new Promise((resolve) => {
      if (typeof RTCPeerConnection === 'undefined') {
        resolve({ supported: false, srflx: [], host: [] });
        return;
      }
      const srflx = new Set();
      const host = new Set();
      let done = false;
      let pc = null;
      const finish = () => {
        if (done) return;
        done = true;
        try { pc && pc.close(); } catch (_) {}
        resolve({ supported: true, srflx: [...srflx], host: [...host] });
      };
      const timer = setTimeout(finish, 1800);
      try {
        pc = new RTCPeerConnection({
          iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }],
        });
        pc.createDataChannel('probe');
        pc.onicecandidate = (e) => {
          if (!e.candidate) {
            clearTimeout(timer);
            finish();
            return;
          }
          const cand = e.candidate.candidate || '';
          const parts = cand.split(' ');
          const addr = parts[4];
          const typeIdx = parts.indexOf('typ');
          const typ = typeIdx >= 0 ? parts[typeIdx + 1] : '';
          if (addr && typ === 'srflx') srflx.add(addr);
          else if (addr && typ === 'host') host.add(addr);
        };
        pc.createOffer().then((offer) => pc.setLocalDescription(offer)).catch(() => {
          clearTimeout(timer);
          finish();
        });
      } catch (_) {
        clearTimeout(timer);
        finish();
      }
    });

  const makeEl = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  };

  const initEdgeTrace = async () => {
    const box = document.getElementById('cf-edge-trace');
    if (!box) return;

    const runProbes = async () => {
      box.textContent = '';
      const loadingHead = makeEl('div', 'edge-card__head');
      loadingHead.append(
        makeEl('h3', 'edge-card__title', L('Visitor Connection & Fingerprint Lab', '访客连接与指纹实验室')),
        makeEl('span', 'edge-card__meta', L('Probing exits & browser traits…', '正在探测多路出口与浏览器指纹…'))
      );
      box.append(loadingHead);

      const fpData = await computeClientFingerprint();
      const [edgeRes, cnRes, v6Res, rtcRes] = await Promise.all([
        fetchJsonTimeout(`${API_BASE}/edge?fp=${encodeURIComponent(fpData.fp)}`, 6000),
        fetchJsonTimeout('https://myip.ipip.net/json', 5000),
        fetchJsonTimeout('https://api6.ipify.org?format=json', 4500),
        probeWebRTC(),
      ]);

      box.textContent = '';

      // Header
      const head = makeEl('div', 'edge-card__head');
      const titleWrap = makeEl('div', 'edge-card__title-wrap');
      titleWrap.append(
        makeEl('h3', 'edge-card__title', L('Visitor Connection & Fingerprint Lab', '访客连接与指纹实验室')),
        makeEl('span', 'edge-card__meta', L('Probed locally · Not stored', '本地实时探测 · 不入库保存'))
      );
      const reProbeBtn = makeEl('button', 'edge-copy-btn', L('Re-probe', '重新探测'));
      reProbeBtn.type = 'button';
      reProbeBtn.addEventListener('click', runProbes);
      head.append(titleWrap, reProbeBtn);
      box.append(head);

      const edge = edgeRes.ok ? edgeRes.data : null;
      const cnData = cnRes.ok && cnRes.data?.ret === 'ok' ? cnRes.data.data : null;
      const directIp = cnData?.ip || '';
      const edgeIp = edge?.ip || '';
      const ipv6Ip = v6Res.ok && v6Res.data?.ip && v6Res.data.ip.includes(':') ? v6Res.data.ip : '';

      // Section 1: Consistency Verdict Badges
      const verdicts = makeEl('div', 'edge-verdicts');
      const addPill = (cls, text) => verdicts.append(makeEl('span', `edge-pill ${cls}`, text));

      if (directIp && edgeIp) {
        if (directIp === edgeIp) {
          addPill('is-ok', L(`Direct Exit (${edgeIp})`, `直连出口 (${edgeIp})`));
        } else {
          addPill('is-info', L('Split-Proxy Detected (CN ≠ Edge)', '分流代理生效（国内直连 ≠ 本站出口）'));
        }
      } else if (edgeIp) {
        addPill('is-info', L(`Edge Exit (${edgeIp})`, `本站出口 (${edgeIp})`));
      }

      if (fpData.tz && edge?.timezone) {
        if (fpData.tz === edge.timezone) {
          addPill('is-ok', L(`TZ Match (${fpData.tz})`, `时区一致 (${fpData.tz})`));
        } else {
          addPill('is-warn', L(`TZ Mismatch (${fpData.tz} vs ${edge.timezone})`, `时区偏差 (${fpData.tz} ≠ ${edge.timezone})`));
        }
      }

      if (edge?.country) {
        const primaryLang = (fpData.langs.split(',')[0] || '').toLowerCase();
        const zhRegion = ['CN', 'TW', 'HK', 'MO', 'SG'].includes(edge.country);
        const langMatch = (primaryLang.startsWith('zh') && zhRegion) || (!primaryLang.startsWith('zh') && !zhRegion);
        addPill(
          langMatch ? 'is-ok' : 'is-warn',
          langMatch ? L('Lang/Region Aligned', '语言与地区匹配') : L(`Lang/Region Skew (${primaryLang || '—'} vs ${edge.country})`, `语言/地区偏差 (${primaryLang || '—'} vs ${edge.country})`)
        );
      }

      if (!rtcRes.supported) {
        addPill('is-info', L('WebRTC Disabled', 'WebRTC 已禁用'));
      } else if (rtcRes.srflx.length > 0) {
        if (directIp && edgeIp && directIp !== edgeIp && rtcRes.srflx.includes(directIp)) {
          addPill('is-warn', L(`WebRTC Leak (${directIp})`, `WebRTC 泄漏直连 IP (${directIp})`));
        } else if (edgeIp && rtcRes.srflx.includes(edgeIp)) {
          addPill('is-ok', L('WebRTC Follows Proxy', 'WebRTC 走代理出口'));
        } else {
          addPill('is-info', L(`WebRTC Public: ${rtcRes.srflx.join(', ')}`, `WebRTC 公网: ${rtcRes.srflx.join(', ')}`));
        }
      } else {
        addPill('is-ok', L('WebRTC Protected (mDNS / No Leak)', 'WebRTC 已保护（仅 mDNS / 无公网泄漏）'));
      }
      box.append(verdicts);

      // Section 1.5: Detailed Visitor Profile Summary (Humanizer-calibrated)
      const summaryBox = makeEl('div', 'edge-summary');
      summaryBox.append(makeEl('div', 'edge-summary__title', L('Profile Summary', '画像摘要')));

      const cnLocText = cnData?.location ? cnData.location.filter(Boolean).join(' · ') : '';
      const edgeLocText = edge ? [edge.city, edge.region, edge.country].filter(Boolean).join(', ') : '';
      const edgeAsnText = edge?.asn ? `AS${edge.asn}${edge.asOrganization ? ` (${edge.asOrganization})` : ''}` : (edge?.asOrganization || '');
      const skewVal = edge?.ts ? Math.round(Date.now() - Date.parse(edge.ts)) : null;

      // Paragraph 1: Network & Exit Path
      let p1 = '';
      if (directIp && edgeIp && directIp !== edgeIp) {
        p1 = L(
          `Your browser is using split-routing or a proxy: domestic traffic exits directly via ${directIp}${cnLocText ? ` (${cnLocText})` : ''}${cnRes.rtt !== null ? ` at ${cnRes.rtt} ms RTT` : ''}, while requests to this site exit through ${edgeIp}${edgeLocText ? ` (${edgeLocText})` : ''}${edgeAsnText ? `, ${edgeAsnText}` : ''} via ${edge?.httpProtocol || 'HTTPS'} (${edge?.tlsVersion || 'TLS'}${edge?.tlsCipher ? ` / ${edge.tlsCipher}` : ''})${edgeRes.rtt !== null ? ` at ${edgeRes.rtt} ms RTT` : ''}.`,
          `从本次连接来看，你的网络正在使用分流或代理：国内直连出口为 ${directIp}${cnLocText ? `（${cnLocText}）` : ''}${cnRes.rtt !== null ? `，往返延迟 ${cnRes.rtt} ms` : ''}；访问本站的出口为 ${edgeIp}${edgeLocText ? `（${edgeLocText}）` : ''}${edgeAsnText ? `，归属 ${edgeAsnText}` : ''}，走 ${edge?.httpProtocol || 'HTTPS'}（${edge?.tlsVersion || 'TLS'}${edge?.tlsCipher ? ` / ${edge.tlsCipher}` : ''}）${edgeRes.rtt !== null ? `，请求耗时 ${edgeRes.rtt} ms` : ''}。`
        );
      } else if (edgeIp) {
        p1 = L(
          `Your connection reaches this site directly from ${edgeIp}${edgeLocText ? ` (${edgeLocText})` : ''}${edgeAsnText ? `, ${edgeAsnText}` : ''}${cnLocText ? ` (${cnLocText})` : ''} over ${edge?.httpProtocol || 'HTTPS'} (${edge?.tlsVersion || 'TLS'}${edge?.tlsCipher ? ` / ${edge.tlsCipher}` : ''})${edgeRes.rtt !== null ? ` with ${edgeRes.rtt} ms RTT` : ''}.`,
          `你当前通过直连方式访问本站，出口 IP 为 ${edgeIp}${cnLocText ? `（${cnLocText}）` : edgeLocText ? `（${edgeLocText}）` : ''}${edgeAsnText ? `，归属 ${edgeAsnText}` : ''}，使用 ${edge?.httpProtocol || 'HTTPS'}（${edge?.tlsVersion || 'TLS'}${edge?.tlsCipher ? ` / ${edge.tlsCipher}` : ''}）${edgeRes.rtt !== null ? `，往返延迟 ${edgeRes.rtt} ms` : ''}。`
        );
      } else {
        p1 = L('Unable to determine the site access exit in this probe.', '本次未能完整探测到本站访问出口信息。');
      }
      p1 += ipv6Ip
        ? L(` Public IPv6 is active (${ipv6Ip}).`, ` 公网 IPv6 可用（${ipv6Ip}）。`)
        : L(' No public IPv6 exit was detected (IPv4-only).', ' 未检测到公网 IPv6 出口（当前为纯 IPv4）。');
      summaryBox.append(makeEl('p', '', p1));

      // Paragraph 2: Disguise, Consistency & WebRTC Leak
      const p2Parts = [];
      if (fpData.tz && edge?.timezone) {
        p2Parts.push(
          fpData.tz === edge.timezone
            ? L(`Browser timezone (${fpData.tz}) matches the exit IP timezone.`, `浏览器时区（${fpData.tz}）与出口 IP 所在时区一致。`)
            : L(`Browser timezone (${fpData.tz}) differs from the exit IP timezone (${edge.timezone}), which is a clear proxy signal.`, `浏览器时区为 ${fpData.tz}，而出口 IP 位于 ${edge.timezone}，时区差异会暴露代理特征。`)
        );
      }
      if (edge?.country && fpData.langs) {
        const primaryLang = (fpData.langs.split(',')[0] || '').trim();
        const zhRegion = ['CN', 'TW', 'HK', 'MO', 'SG'].includes(edge.country);
        const langMatch = (primaryLang.toLowerCase().startsWith('zh') && zhRegion) || (!primaryLang.toLowerCase().startsWith('zh') && !zhRegion);
        p2Parts.push(
          langMatch
            ? L(`Primary language (${primaryLang}) aligns with exit region ${edge.country}.`, `首选语言（${primaryLang}）与出口地区 ${edge.country} 相符。`)
            : L(`Primary language (${primaryLang}) does not match exit region ${edge.country}.`, `首选语言（${primaryLang}）与出口地区（${edge.country}）不一致。`)
        );
      }
      if (skewVal !== null) {
        p2Parts.push(
          L(`Local clock skew relative to the server is ${skewVal >= 0 ? '+' : ''}${skewVal} ms.`, `本地系统时钟与服务端时间偏差为 ${skewVal >= 0 ? '+' : ''}${skewVal} ms。`)
        );
      }
      if (!rtcRes.supported) {
        p2Parts.push(L('WebRTC is disabled in this browser.', '当前浏览器已禁用 WebRTC。'));
      } else if (rtcRes.srflx.length > 0) {
        if (directIp && edgeIp && directIp !== edgeIp && rtcRes.srflx.includes(directIp)) {
          p2Parts.push(L(`WebRTC STUN exposed your direct IP (${directIp}) alongside the proxy exit.`, `WebRTC 探测暴露了你的国内直连 IP（${directIp}），存在直连 IP 泄漏风险。`));
        } else {
          p2Parts.push(L(`WebRTC STUN resolved public address ${rtcRes.srflx.join(', ')}, without leaking a separate direct IP.`, `WebRTC STUN 返回的公网地址为 ${rtcRes.srflx.join(', ')}，未发现额外直连 IP 泄漏。`));
        }
      } else {
        p2Parts.push(L('WebRTC returned no public srflx IP (protected by mDNS or blocked).', 'WebRTC 未返回公网 srflx 地址（已由 mDNS 隐藏或被拦截）。'));
      }
      summaryBox.append(makeEl('p', '', p2Parts.join(' ')));

      // Paragraph 3: Device, Rendering & Fingerprint Trackability
      const capsEnabled = Object.entries(fpData.caps).filter(([, ok]) => ok).map(([k]) => k).join(' / ') || 'None';
      const p3 = L(
        `Without any permission prompt, your browser exposes ${fpData.platform || 'unknown platform'} (${fpData.cores || '?'} CPU threads${fpData.memory ? `, ~${fpData.memory} GB RAM` : ''}), a ${fpData.scr} display (viewport ${fpData.vp}, ${fpData.dpr}x, ${fpData.colorGamut}/${fpData.hdr}, ${fpData.colorScheme} theme), and WebGL renderer "${fpData.webglRenderer}". Combining Canvas (${fpData.canvasHash}), Audio (${fpData.audioHash}), and WebGL (${fpData.webglHash}) yields device fingerprint ${fpData.fp} (automation webdriver=${fpData.webdriver}, DNT=${fpData.dnt}; capabilities: ${capsEnabled}).`,
        `在无需任何权限弹窗的情况下，浏览器暴露了 ${fpData.platform || '未知平台'}（${fpData.cores || '?'} 线程${fpData.memory ? `、约 ${fpData.memory} GB 内存` : ''}）、${fpData.scr} 屏幕（视口 ${fpData.vp}、${fpData.dpr}x 缩放、${fpData.colorGamut}/${fpData.hdr}、${fpData.colorScheme} 主题）以及显卡渲染器「${fpData.webglRenderer}」。综合 Canvas（${fpData.canvasHash}）、Audio（${fpData.audioHash}）与 WebGL（${fpData.webglHash}）后，可生成设备指纹 ${fpData.fp}（自动化标记 webdriver=${fpData.webdriver}，DNT=${fpData.dnt}；支持能力：${capsEnabled}）。`
      );
      summaryBox.append(makeEl('p', '', p3));
      box.append(summaryBox);

      // Section 2: Multi-Route Outbound Exits
      box.append(makeEl('div', 'edge-subhead', L('Multi-Route Outbound Exits', '多出口路径探测')));
      const exitsGrid = makeEl('div', 'edge-exits-grid');

      const buildExitCard = (label, primary, lines) => {
        const card = makeEl('div', 'edge-exit-box');
        card.append(makeEl('span', 'edge-exit-box__label', label));
        card.append(makeEl('strong', 'edge-mono', primary));
        lines.forEach((ln) => card.append(makeEl('div', 'edge-exit-box__meta', ln)));
        return card;
      };

      const cnLoc = cnData?.location ? cnData.location.filter(Boolean).join(' · ') : '';
      exitsGrid.append(
        buildExitCard(
          L('Direct CN Exit', '国内直连出口'),
          directIp || L('Unavailable / Blocked', '未连通或超时'),
          [
            cnLoc || (cnRes.ok ? '—' : cnRes.error),
            cnRes.rtt !== null ? `RTT ${cnRes.rtt} ms` : 'RTT —',
          ]
        )
      );

      const edgeLoc = edge ? [edge.city, edge.region, edge.country].filter(Boolean).join(', ') : '—';
      const edgeAsn = edge?.asn ? `AS${edge.asn} ${edge.asOrganization || ''}`.trim() : (edge?.asOrganization || '—');
      exitsGrid.append(
        buildExitCard(
          L(`Site Access Exit (${edge?.colo || '—'})`, `本站访问出口（${edge?.colo || '—'}）`),
          edgeIp || '—',
          [
            `${edgeLoc} · ${edgeAsn}`,
            `Fetch RTT ${edgeRes.rtt !== null ? `${edgeRes.rtt} ms` : '—'}${edge?.clientTcpRtt !== null && edge?.clientTcpRtt !== undefined ? ` · TCP ${edge.clientTcpRtt} ms` : ''}`,
          ]
        )
      );

      const rtcText = rtcRes.srflx.length
        ? `srflx: ${rtcRes.srflx.join(', ')}`
        : rtcRes.host.length
          ? `host: ${rtcRes.host.slice(0, 2).join(', ')}`
          : L('No ICE candidates', '无 ICE 候选地址');
      exitsGrid.append(
        buildExitCard(
          L('IPv6 & WebRTC Probe', 'IPv6 与 WebRTC 探测'),
          ipv6Ip || L('IPv4-only / No IPv6', '仅 IPv4 / 无公网 IPv6'),
          [
            v6Res.rtt !== null ? L(`Probe RTT ${v6Res.rtt} ms`, `探测延迟 ${v6Res.rtt} ms`) : 'IPv6 —',
            rtcText,
          ]
        )
      );
      box.append(exitsGrid);

      // Section 3: Transport & Fingerprint IDs
      box.append(makeEl('div', 'edge-subhead', L('Transport & Fingerprint IDs', '传输层与设备指纹')));
      const fpGrid = makeEl('div', 'edge-trace-grid');
      const addKv = (grid, label, val, mono = false, copyable = false) => {
        const item = makeEl('div', 'edge-trace-item');
        item.append(makeEl('span', '', label));
        const valEl = makeEl('strong', mono ? 'edge-mono' : '', val || '—');
        if (copyable && val) {
          valEl.title = L('Click to copy', '点击复制');
          valEl.style.cursor = 'pointer';
          valEl.addEventListener('click', () => {
            navigator.clipboard?.writeText(val).catch(() => {});
            const prev = valEl.textContent;
            valEl.textContent = L('Copied!', '已复制');
            setTimeout(() => { valEl.textContent = prev; }, 900);
          });
        }
        item.append(valEl);
        grid.append(item);
      };

      const askUsed = edge?.rateLimit ? Math.max(edge.rateLimit.askIpUsed || 0, edge.rateLimit.askFpUsed || 0) : 0;
      const askLimit = edge?.rateLimit?.askLimit || 20;
      const skewMs = edge?.ts ? Math.round(Date.now() - Date.parse(edge.ts)) : null;

      addKv(fpGrid, L('Device Fingerprint (SHA-256)', '综合设备指纹（点击复制）'), fpData.fp, true, true);
      addKv(fpGrid, L('Server Connection FP', '服务端连接指纹'), edge?.serverFp || '—', true);
      addKv(fpGrid, L('Protocol & Cipher', '协议与加密套件'), `${edge?.httpProtocol || '—'} · ${edge?.tlsVersion || '—'}${edge?.tlsCipher ? ` · ${edge.tlsCipher}` : ''}`, true);
      addKv(fpGrid, L('Clock Skew vs Edge', '本地与边缘时钟偏差'), skewMs !== null ? `${skewMs >= 0 ? '+' : ''}${skewMs} ms` : '—', true);
      addKv(fpGrid, L('Q&A Rate Limit (IP / FP)', '问答限流配额（IP / 指纹）'), `${askUsed} / ${askLimit} ${L('per hour', '次/小时')}`, true);
      addKv(fpGrid, L('Canvas 2D Hash', 'Canvas 2D 指纹'), fpData.canvasHash, true);
      addKv(fpGrid, L('AudioContext Hash', 'AudioContext 指纹'), fpData.audioHash, true);
      addKv(fpGrid, L('WebGL GPU', 'WebGL 显卡渲染器'), `${fpData.webglRenderer} (${fpData.webglHash})`, false);
      box.append(fpGrid);

      // Section 4: Hardware, Display & Runtime Capabilities
      box.append(makeEl('div', 'edge-subhead', L('Hardware, Display & Runtime', '硬件、显示与运行环境')));
      const envGrid = makeEl('div', 'edge-trace-grid');
      const capsList = Object.entries(fpData.caps).filter(([, ok]) => ok).map(([k]) => k).join(', ') || '—';
      addKv(envGrid, L('CPU & Memory', 'CPU 核心与内存'), `${fpData.cores || '—'} cores · ${fpData.memory ? `${fpData.memory} GB` : '—'} · ${fpData.platform || '—'}`);
      addKv(envGrid, L('Screen & Gamut', '屏幕、色域与缩放'), `${fpData.scr} (vp ${fpData.vp}) · ${fpData.dpr}x · ${fpData.colorDepth}bit · ${fpData.colorGamut}/${fpData.hdr}`);
      addKv(envGrid, L('Theme & Touch', '主题偏好与触控'), `${fpData.colorScheme} · touch ${fpData.touch}`);
      addKv(envGrid, L('Timezone (Local vs IP)', '时区（本地 vs 出口）'), `${fpData.tz || '—'} / ${edge?.timezone || '—'}`);
      addKv(envGrid, L('Languages', '浏览器语言'), fpData.langs || '—');
      addKv(envGrid, L('Network API', '网络接口估计'), fpData.netInfo);
      addKv(envGrid, L('Automation / Privacy', '自动化与隐私标记'), `webdriver=${fpData.webdriver} · cookie=${fpData.cookies} · dnt=${fpData.dnt}`, true);
      addKv(envGrid, L('Capabilities', '浏览器能力'), capsList, true);
      box.append(envGrid);
    };

    runProbes();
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
        const [{ fp }, token] = await Promise.all([
          computeClientFingerprint(),
          getTurnstileToken('ask'),
        ]);
        const res = await fetch(`${API_BASE}/ask`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q, token, fp }),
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
        const [{ fp }, token] = await Promise.all([
          computeClientFingerprint(),
          getTurnstileToken('contact'),
        ]);
        const res = await fetch(`${API_BASE}/contact`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: fd.get('name'),
            contact: fd.get('contact'),
            message: fd.get('message'),
            lang: zh ? 'zh' : 'en',
            token,
            fp,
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
