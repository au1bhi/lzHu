/* Chinese-language copy of network-status.js for /zh/status/. The logic is the
   same; when changing one file, apply the change to the other. */
(() => {
  'use strict';
  const root = document.getElementById('network-status');
  if (!root) return;
  const $ = id => document.getElementById('ns-' + id);
  const historySlots = 84;
  const groupTitle = 'Cloudflare 边缘节点';
  const allowedHref = /^https:\/\/(au1bhi\.com|notellm\.au1bhi\.com|judge\.au1bhi\.com)$/;
  const labels = {operational: 'Accept', degraded: 'Partial', down: 'Time Limit Exceed', unknown: 'Skipped', stale: 'Skipped'};
  const meanings = {
    operational: '运行正常 / 可达',
    degraded: 'Cloudflare 边缘可达，部分服务离线',
    down: '离线或不可达',
    unknown: '无有效检测记录',
    stale: '检测数据已过期'
  };
  const overviewCatalog = {
    'public-web': {
      title: '公开站点与应用',
      icon: 'globe',
      items: {
        site: {name: 'au1bhi.com', tag: '个人主页与简历'},
        notellm: {name: 'NoteLLM', tag: '学习问答系统'},
        domjudge: {name: 'DOMjudge', tag: '在线评测平台'}
      }
    },
    servers: {
      title: '服务器节点',
      icon: 'server',
      items: {
        'cn-shanghai': {name: '上海核心节点', tag: '入口 · CrowdSec'},
        'us-primary': {name: '美国主节点', tag: '源站 · CrowdSec'},
        'us-premium': {name: '美国优选节点', tag: '源站 · CrowdSec'}
      }
    },
    services: {
      title: '隧道与工具服务',
      icon: 'plug',
      items: {
        mcp: {name: 'MCP 服务', tag: '加密隧道'},
        'ai-gateway': {name: 'AI 聚合网关', tag: '模型聚合'},
        'remote-ide': {name: '远程开发环境', tag: '加密隧道'}
      }
    }
  };
  const svgNS = 'http://www.w3.org/2000/svg';
  let latest = null;
  let busy = false;
  let eventLimit = 20;
  const date = time => new Date(time).toLocaleString('zh-CN', {timeZone: 'Asia/Shanghai', hour12: false});
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function svgIcon(kind, cls) {
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    if (cls) svg.setAttribute('class', cls);
    const paths = {
      globe: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'],
      server: ['M3 4h18v6H3z', 'M3 14h18v6H3z', 'M7 7h.01', 'M7 17h.01'],
      plug: ['M12 22v-5', 'M9 8V2', 'M15 8V2', 'M18 8v5a6 6 0 0 1-12 0V8h12z'],
      shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'm9 12 2 2 4-4'],
      arrow: ['M7 17 17 7', 'M8.5 7H17v8.5']
    }[kind] || [];
    for (const d of paths) {
      const p = document.createElementNS(svgNS, 'path');
      p.setAttribute('d', d);
      svg.append(p);
    }
    return svg;
  }
  function pill(state) {
    const shown = state === 'operational' || state === 'down' || state === 'degraded' ? state : 'unknown';
    const node = el('span', labels[state] || labels.unknown, 'ns-pill ' + shown);
    node.title = meanings[state] || meanings.unknown;
    node.setAttribute('aria-label', (labels[state] || labels.unknown) + '：' + node.title);
    return node;
  }
  function activeComponents(data) {
    if (!Array.isArray(data?.components)) return [];
    return data.components.filter(c => c && c.id !== 'shared' && c.state !== 'excluded');
  }
  function valid(data) {
    if (data?.version !== 1 || !Array.isArray(data.components) || !Array.isArray(data.events)) return false;
    const groups = activeComponents(data);
    if (!groups.length) return false;
    const base = groups[0].probeHistory;
    return groups.every(c =>
      Array.isArray(c.nodes) && c.nodes.length <= 512 && c.nodes.every(n => typeof n.name === 'string' && n.name.length <= 160 && Object.hasOwn(labels, n.state)) &&
      Array.isArray(c.probeHistory) && c.probeHistory.length === historySlots && c.probeHistory.every((d, i, all) =>
        Number.isFinite(d.startAt) && d.endAt === d.startAt + 7200000 && (!i || d.startAt === all[i - 1].endAt) &&
        d.startAt === base[i].startAt && d.endAt === base[i].endAt &&
        Number.isFinite(d.samples) && d.samples >= 0 && Object.hasOwn(labels, d.state)));
  }
  function stale() { return !Number.isFinite(latest?.checkedAt) || Date.now() - latest.checkedAt >= 7500000 || latest.checkedAt > Date.now() + 30000; }
  function banner(state, note) {
    const shown = ['operational', 'degraded', 'down'].includes(state) ? state : 'unknown';
    $('banner').className = 'ns-banner ' + shown;
    $('headline').textContent = shown === 'operational'
      ? 'Accept · 全站服务与 Cloudflare 边缘运行正常'
      : shown === 'degraded'
        ? 'Partial · Cloudflare 边缘可达，部分服务离线'
        : shown === 'down'
          ? 'Time Limit Exceed · Cloudflare 边缘不可达'
          : 'Skipped · 暂无有效检测数据';
    $('note').textContent = note;
  }
  function aggregate(groups, expired) {
    const nodes = groups.flatMap(g => g.nodes.map(n => ({...n, state: expired ? 'stale' : n.state, delayMs: expired ? null : n.delayMs})));
    const okCount = nodes.filter(n => n.state === 'operational').length;
    const downCount = nodes.filter(n => n.state === 'down').length;
    const currentState = expired ? 'unknown' : okCount > 0 ? 'operational' : downCount > 0 ? 'down' : 'unknown';
    const delays = nodes.filter(n => n.state === 'operational' && Number.isFinite(n.delayMs)).map(n => n.delayMs);
    const bestLatencyMs = !expired && delays.length ? Math.min(...delays) : null;

    const mergedHistory = [];
    for (let i = 0; i < historySlots; i++) {
      const slots = groups.map(g => g.probeHistory[i]);
      const startAt = slots[0].startAt;
      const endAt = slots[0].endAt;
      const checkedTimes = slots.map(s => s.checkedAt).filter(Number.isFinite);
      const checkedAt = checkedTimes.length ? Math.max(...checkedTimes) : null;
      const rawSamples = slots.reduce((sum, s) => sum + s.samples, 0);
      const anyOperational = slots.some(s => s.samples > 0 && Number.isFinite(s.availability) && s.availability > 0);
      const monitorError = slots.find(s => s.monitorError && Number.isFinite(s.monitorError.at))?.monitorError || null;
      if (anyOperational) {
        mergedHistory.push({startAt, endAt, checkedAt, state: 'operational', availability: 100, samples: 1, monitorError: null});
      } else if (rawSamples > 0) {
        mergedHistory.push({startAt, endAt, checkedAt, state: 'down', availability: 0, samples: 1, monitorError: null});
      } else {
        mergedHistory.push({startAt, endAt, checkedAt, state: 'unknown', availability: null, samples: 0, monitorError});
      }
    }

    const reachableSlots = mergedHistory.filter(s => s.state === 'operational').length;
    const unreachableSlots = mergedHistory.filter(s => s.state === 'down').length;
    const skippedSlots = mergedHistory.length - reachableSlots - unreachableSlots;
    return {currentState, bestLatencyMs, mergedHistory, reachableSlots, unreachableSlots, skippedSlots};
  }
  function renderOverview(overview) {
    const matrix = $('matrix');
    const shield = $('shield');
    const onlineEl = $('services-online');
    const updatedEl = $('overview-updated');
    if (!matrix || !shield) return;
    matrix.replaceChildren();
    shield.replaceChildren();
    shield.hidden = true;
    if (!overview || overview.version !== 1 || !Array.isArray(overview.groups)) {
      matrix.append(el('p', '服务总览数据暂未就绪。', 'ns-empty'));
      if (onlineEl) onlineEl.textContent = '—';
      if (updatedEl) updatedEl.textContent = '';
      return {hasDown: false, online: 0, total: 0};
    }

    const freshnessMs = (Number.isFinite(overview.freshnessSeconds) ? overview.freshnessSeconds : 900) * 1000;
    const isStale = !Number.isFinite(overview.checkedAt) || Date.now() - overview.checkedAt >= freshnessMs || overview.checkedAt > Date.now() + 30000;
    if (updatedEl) {
      updatedEl.textContent = Number.isFinite(overview.checkedAt)
        ? (isStale ? '已过期 · ' : '巡检于 ') + date(overview.checkedAt) + '（北京时间）'
        : '';
    }

    let total = 0;
    let online = 0;
    let hasDown = false;

    for (const grp of overview.groups) {
      const cat = overviewCatalog[grp.id];
      if (!cat || !Array.isArray(grp.items)) continue;
      const card = el('section', undefined, 'ns-card');
      const head = el('div', undefined, 'ns-card__head');
      const titleWrap = el('div', undefined, 'ns-card__title');
      titleWrap.append(svgIcon(cat.icon, 'ns-card__icon'), el('h3', cat.title));

      let grpOnline = 0;
      let grpDown = 0;
      const list = el('div', undefined, 'ns-card__list');

      for (const item of grp.items) {
        const meta = cat.items[item.id];
        if (!meta) continue;
        total++;
        const st = isStale ? 'stale' : (item.state === 'operational' || item.state === 'down' ? item.state : 'unknown');
        if (st === 'operational') { online++; grpOnline++; }
        if (st === 'down') { hasDown = true; grpDown++; }

        const row = el('div', undefined, 'ns-service-row ' + (st === 'stale' ? 'unknown' : st));
        const main = el('div', undefined, 'ns-service-main');
        main.append(el('span', undefined, 'ns-dot'));
        const textWrap = el('div', undefined, 'ns-service-text');
        if (typeof item.href === 'string' && allowedHref.test(item.href)) {
          const link = el('a', meta.name, 'ns-service-name ns-service-link');
          link.href = item.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.append(svgIcon('arrow'));
          textWrap.append(link);
        } else {
          textWrap.append(el('span', meta.name, 'ns-service-name'));
        }
        if (meta.tag) textWrap.append(el('span', meta.tag, 'ns-service-tag'));
        main.append(textWrap);

        const right = el('div', undefined, 'ns-service-meta');
        const latencyText = st === 'operational' && Number.isFinite(item.latencyMs) ? item.latencyMs + ' ms' : '—';
        right.append(el('span', latencyText, 'ns-service-latency'), pill(st));
        row.append(main, right);
        list.append(row);
      }

      const grpState = isStale ? 'unknown' : grpDown ? (grpOnline ? 'degraded' : 'down') : 'operational';
      const countBadge = el('span', grpOnline + ' / ' + grp.items.length, 'ns-card__count ' + grpState);
      head.append(titleWrap, countBadge);
      card.append(head, list);
      matrix.append(card);
    }

    if (onlineEl) onlineEl.textContent = total ? online + ' / ' + total : '—';

    const sec = overview.security;
    if (sec && typeof sec === 'object') {
      const secState = isStale ? 'stale' : (sec.state === 'operational' || sec.state === 'down' ? sec.state : 'unknown');
      if (secState === 'down') hasDown = true;
      shield.className = 'ns-shield ' + (secState === 'stale' ? 'unknown' : secState);
      shield.hidden = false;

      const brand = el('div', undefined, 'ns-shield__brand');
      const titleBox = el('div');
      const titleRow = el('div', undefined, 'ns-shield__title');
      titleRow.append(el('span', 'CrowdSec 主动防御'), pill(secState));
      titleBox.append(titleRow, el('p', '全节点行为识别与社区威胁情报联动拦截（已脱敏）', 'ns-shield__sub'));
      brand.append(svgIcon('shield', 'ns-shield__icon'), titleBox);

      const chips = el('div', undefined, 'ns-shield__chips');
      const makeChip = (label, val) => {
        const c = el('span', undefined, 'ns-chip');
        c.append(el('span', label), el('strong', val));
        return c;
      };
      if (typeof sec.bouncer === 'string') chips.append(makeChip('防火墙引擎', sec.bouncer));
      if (Number.isFinite(sec.protectedNodes)) chips.append(makeChip('受保护节点', sec.protectedNodes + ' 台'));
      if (Number.isFinite(sec.blocklistSize)) chips.append(makeChip('威胁情报黑名单', sec.blocklistSize.toLocaleString('en-US') + '+ IP'));
      if (Number.isFinite(sec.recentAlerts)) chips.append(makeChip('24h 本地告警', String(sec.recentAlerts)));
      shield.append(brand, chips);
    }

    return {hasDown, online, total};
  }
  function deriveEvents(mergedHistory) {
    const events = [];
    let prev = null;
    for (const slot of mergedHistory) {
      if (slot.state !== 'operational' && slot.state !== 'down') continue;
      if (prev && slot.state !== prev.state) {
        events.push({
          at: slot.checkedAt || slot.endAt,
          previousAt: prev.checkedAt || prev.endAt,
          before: prev.state,
          state: slot.state,
          startAt: slot.startAt,
          endAt: slot.endAt
        });
      }
      prev = slot;
    }
    return events.reverse();
  }
  function renderEvents(mergedHistory) {
    $('events').replaceChildren();
    const events = deriveEvents(mergedHistory);
    for (const e of events.slice(0, eventLimit)) {
      const card = el('article', undefined, 'ns-event');
      const time = el('time', date(e.at) + '（北京时间）'); time.dateTime = new Date(e.at).toISOString();
      const verdict = labels[e.before] + ' → ' + labels[e.state];
      card.append(time, el('h3', groupTitle + ' · ' + verdict));
      card.append(el('p', e.state === 'operational'
        ? 'Cloudflare 边缘恢复可达（至少一条探测路径成功）。'
        : '该检测区间内所有 Cloudflare 边缘探测均失败。', 'ns-event-summary'));
      card.append(el('p', '观测对比时间：' + date(e.previousAt) + ' → ' + date(e.at) + '（北京时间）。监测点：阿里云上海。', 'ns-event-context'));
      $('events').append(card);
    }
    if (!events.length) $('events').append(el('p', '最近 7 天 Cloudflare 边缘可达性无状态变化。', 'ns-empty'));
    if (events.length > eventLimit) {
      const more = el('button', '加载更多状态变化（还有 ' + (events.length - eventLimit) + ' 条）', 'ns-button ns-events-more'); more.type = 'button';
      more.addEventListener('click', () => {
        const firstNew = eventLimit;
        eventLimit += 20;
        renderEvents(mergedHistory);
        const card = $('events').querySelectorAll('.ns-event')[firstNew];
        if (card) { card.tabIndex = -1; card.focus({preventScroll: true}); }
      });
      $('events').append(more);
    }
  }
  function render() {
    if (!latest) return;
    const expired = stale();
    const groups = activeComponents(latest);
    const {currentState, bestLatencyMs, mergedHistory, reachableSlots, unreachableSlots, skippedSlots} = aggregate(groups, expired);
    const measured = reachableSlots + unreachableSlots;
    const overviewSummary = renderOverview(latest.overview);

    $('components').replaceChildren();
    const section = el('section', undefined, 'ns-component'); section.dataset.group = 'cloudflare-edge';
    const head = el('div', undefined, 'ns-component-head');
    const heading = el('div', undefined, 'ns-group-title');
    heading.append(el('h3', groupTitle), pill(expired ? 'stale' : currentState));
    head.append(heading);

    const statusText = expired ? '当前数据已过期'
      : currentState === 'operational' ? '当前状态：边缘可达'
      : currentState === 'down' ? '当前状态：边缘不可达'
      : '当前状态：暂无有效结果';
    const ratioText = measured ? '最近 7 天有效探测 ' + reachableSlots + ' / ' + measured + ' 次可达' : '暂无有效探测记录';
    head.append(el('p', statusText + ' · ' + ratioText, 'ns-component-note'));

    const bars = el('div', undefined, 'ns-bars');
    bars.setAttribute('aria-label', groupTitle + '，最近 7 天，每格 2 小时，共 84 格');
    for (const d of mergedHistory) {
      const bar = el('button', undefined, 'ns-bar ' + (Object.hasOwn(labels, d.state) ? d.state : 'unknown')); bar.type = 'button';
      let detail;
      if (d.samples > 0 && Number.isFinite(d.availability)) {
        bar.classList.add('measured');
        bar.style.setProperty('--ns-bar-height', d.availability + '%');
        if (d.availability === 0) bar.classList.add('zero');
        detail = d.state === 'operational'
          ? 'Cloudflare 边缘可达（至少一条探测路径成功）'
          : 'Cloudflare 边缘不可达（全部探测失败）';
      } else if (d.monitorError && Number.isFinite(d.monitorError.at)) {
        const stages = {cadence: '保存探测计划', configuration: '读取探测配置', measurement: '执行探测', 'snapshot-write': '保存检测结果', 'history-write': '保存历史记录', 'journal-write': '保存逐轮日志'};
        const reasons = {timeout: '操作超时', 'controller-unavailable': '探测控制器不可用', 'invalid-inventory': '探测清单无效', 'oversized-response': '控制器响应超出限制', 'storage-error': '文件存储异常', 'invalid-json': '响应或配置格式无效', 'controller-authentication': '探测控制器鉴权失败', 'process-interrupted': '监控进程在本轮完成前中断', 'unexpected-error': '执行异常，诊断位置已保存到逐轮日志'};
        bar.classList.add('monitor-error');
        detail = '监控任务异常，本轮没有有效结果 · 异常记录于 ' + date(d.monitorError.at) + ' · ' + (stages[d.monitorError.stage] || '旧日志未记录失败环节') + ' · ' + (reasons[d.monitorError.reason] || '具体原因未确认');
      } else if (d.startAt <= Date.now() && Date.now() < d.endAt && !d.checkedAt) {
        detail = '等待本轮检测结果' + (Number.isFinite(latest.nextCheckAt) && latest.nextCheckAt >= Date.now() && latest.nextCheckAt < d.endAt ? ' · 预计 ' + date(latest.nextCheckAt) + ' 开始探测' : '');
      } else if (d.checkedAt) detail = '本轮已运行，但没有取得可判定的结果';
      else detail = '该时间区间未保存检测记录';
      const description = (labels[d.state] || labels.unknown) + ' · ' + date(d.startAt) + ' — ' + date(d.endAt) + '（北京时间） · ' + (d.checkedAt ? '检测于 ' + date(d.checkedAt) + ' · ' : '') + detail;
      bar.title = description; bar.setAttribute('aria-label', description);
      const show = () => { $('history-detail').textContent = groupTitle + ' / ' + description; };
      for (const event of ['click', 'focus', 'pointerenter']) bar.addEventListener(event, show);
      bars.append(bar);
    }
    head.append(bars);
    const axis = el('div', undefined, 'ns-axis'); axis.append(el('span', date(mergedHistory[0].startAt)), el('span', '每格 2 小时 · 当前')); head.append(axis);
    section.append(head);
    $('components').append(section);

    const overallState = currentState === 'operational' && overviewSummary.hasDown ? 'degraded' : currentState;
    banner(overallState, expired
      ? '检测数据缺失或超过 2 小时 5 分钟，请以客户端的实际连接为准。'
      : '依据上海监测点的脱敏巡检结果：涵盖公开应用、服务器节点、隧道服务、CrowdSec 防护与 Cloudflare 边缘。');
    if ($('available')) $('available').textContent = reachableSlots;
    if ($('failed')) $('failed').textContent = unreachableSlots;
    if ($('unknown')) $('unknown').textContent = skippedSlots;
    $('latency-mode').textContent = latest.latencyMode === 'unified'
      ? 'Cloudflare 边缘延迟取上海监测点可达路径中的最低值，使用 Clash/Mihomo URL Test 统一延迟模式（目标 gstatic HTTPS 204；同一连接第二次请求计时，失败时可能回退至首次请求）。与本地客户端体验可能不同。'
      : '当前检测结果尚未确认使用统一延迟；请等待下一轮检测。延迟来自上海监测点，与本地客户端可能不同。';
    $('updated').textContent = Number.isFinite(latest.checkedAt) ? '最近边缘探测 ' + date(latest.checkedAt) + '（北京时间）' : '等待首次检测';
    renderEvents(mergedHistory);
    document.dispatchEvent(new CustomEvent('ns:render', {
      detail: {
        groups: [{id: 'cloudflare-edge', probeHistory: mergedHistory}],
        expired,
        available: reachableSlots,
        failed: unreachableSlots,
        unknown: skippedSlots,
        bestLatencyMs,
        checkedAt: latest.checkedAt,
        nextCheckAt: latest.nextCheckAt
      }
    }));
    $('record-start').textContent = latest.startedAt ? '记录始于 ' + date(latest.startedAt) + '（北京时间）。' : '历史将在首次完成检测后开始积累。';
  }
  async function refresh() {
    if (busy) return;
    busy = true; $('refresh').disabled = true; $('connection').textContent = '更新中…';
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(root.dataset.endpoint, {signal: controller.signal, mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error'});
      if (!response.ok) throw new Error('Unavailable');
      const data = await response.json();
      if (!valid(data)) throw new Error('Invalid status');
      latest = data; render(); $('connection').textContent = '服务每 5 分钟巡检 · 边缘每 2 小时探测';
    } catch {
      $('connection').textContent = '更新失败，稍后自动重试';
      if (latest) render();
      if (!latest || stale()) banner('unknown', '监测服务暂时无法访问，此状态不代表业务或 Cloudflare 边缘不可达。');
    } finally { clearTimeout(timer); busy = false; $('refresh').disabled = false; }
  }
  $('refresh').addEventListener('click', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (latest && stale()) render(); refresh(); } });
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
  // Expire displayed successes even while a refresh is in flight or unavailable.
  setInterval(() => { if (!document.hidden && latest && stale()) render(); }, 15000);
  refresh();
})();
