(() => {
  'use strict';
  const root = document.getElementById('network-status');
  if (!root) return;
  const $ = id => document.getElementById('ns-' + id);
  const historySlots = 84;
  const groupTitle = 'Cloudflare Edge';
  const allowedHref = /^https:\/\/(au1bhi\.com|notellm\.au1bhi\.com|judge\.au1bhi\.com)$/;
  const labels = {operational: 'Accept', degraded: 'Partial', down: 'Time Limit Exceed', unknown: 'Skipped', stale: 'Skipped'};
  const meanings = {
    operational: 'Operational / reachable',
    degraded: 'Cloudflare edge reachable; some services offline',
    down: 'Offline or unreachable',
    unknown: 'No valid probe record',
    stale: 'Probe results have expired'
  };
  const overviewCatalog = {
    'public-web': {
      title: 'Public Web & Apps',
      icon: 'globe',
      items: {
        site: {name: 'au1bhi.com', tag: 'Personal site & CV'},
        notellm: {name: 'NoteLLM', tag: 'AI learning workspace'},
        domjudge: {name: 'DOMjudge', tag: 'Online judge system'}
      }
    },
    servers: {
      title: 'Compute Nodes',
      icon: 'server',
      items: {
        'cn-shanghai': {name: 'Shanghai Core', tag: 'Ingress · CrowdSec'},
        'us-primary': {name: 'US Primary', tag: 'Origin · CrowdSec'},
        'us-premium': {name: 'US Premium', tag: 'Origin · CrowdSec'}
      }
    },
    services: {
      title: 'Tunnels & Tools',
      icon: 'plug',
      items: {
        mcp: {name: 'MCP Server', tag: 'Private tunnel'},
        'ai-gateway': {name: 'AI API Gateway', tag: 'Aggregated API'},
        'remote-ide': {name: 'Remote IDE', tag: 'Private tunnel'}
      }
    }
  };
  const svgNS = 'http://www.w3.org/2000/svg';
  let latest = null;
  let busy = false;
  let eventLimit = 20;
  const date = time => new Date(time).toLocaleString('en-GB', {timeZone: 'Asia/Shanghai', year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'});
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
    node.setAttribute('aria-label', (labels[state] || labels.unknown) + ': ' + node.title);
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
      ? 'Accept · All systems & Cloudflare edge operational'
      : shown === 'degraded'
        ? 'Partial · Cloudflare edge reachable, some services offline'
        : shown === 'down'
          ? 'Time Limit Exceed · Cloudflare edge is unreachable'
          : 'Skipped · No valid probe results';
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
      matrix.append(el('p', 'Service overview is not available yet.', 'ns-empty'));
      if (onlineEl) onlineEl.textContent = '—';
      if (updatedEl) updatedEl.textContent = '';
      return {hasDown: false, online: 0, total: 0};
    }

    const freshnessMs = (Number.isFinite(overview.freshnessSeconds) ? overview.freshnessSeconds : 900) * 1000;
    const isStale = !Number.isFinite(overview.checkedAt) || Date.now() - overview.checkedAt >= freshnessMs || overview.checkedAt > Date.now() + 30000;
    if (updatedEl) {
      updatedEl.textContent = Number.isFinite(overview.checkedAt)
        ? (isStale ? 'Expired · ' : 'Checked ') + date(overview.checkedAt) + ' (UTC+8)'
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
      titleRow.append(el('span', 'CrowdSec Active Defense'), pill(secState));
      titleBox.append(titleRow, el('p', 'Automated behavioral detection & community threat intelligence', 'ns-shield__sub'));
      brand.append(svgIcon('shield', 'ns-shield__icon'), titleBox);

      const chips = el('div', undefined, 'ns-shield__chips');
      const makeChip = (label, val) => {
        const c = el('span', undefined, 'ns-chip');
        c.append(el('span', label), el('strong', val));
        return c;
      };
      if (typeof sec.bouncer === 'string') chips.append(makeChip('Firewall', sec.bouncer));
      if (Number.isFinite(sec.protectedNodes)) chips.append(makeChip('Protected nodes', String(sec.protectedNodes)));
      if (Number.isFinite(sec.blocklistSize)) chips.append(makeChip('Blocklist', sec.blocklistSize.toLocaleString('en-US') + '+ IPs'));
      if (Number.isFinite(sec.recentAlerts)) chips.append(makeChip('24h local alerts', String(sec.recentAlerts)));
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
      const time = el('time', date(e.at) + ' (UTC+8)'); time.dateTime = new Date(e.at).toISOString();
      const verdict = labels[e.before] + ' → ' + labels[e.state];
      card.append(time, el('h3', groupTitle + ' · ' + verdict));
      card.append(el('p', e.state === 'operational'
        ? 'Cloudflare edge became reachable again (at least one probe succeeded).'
        : 'All Cloudflare edge probes failed in this interval.', 'ns-event-summary'));
      card.append(el('p', 'Observation comparison: ' + date(e.previousAt) + ' → ' + date(e.at) + ' (UTC+8). Monitoring location: Alibaba Cloud, Shanghai.', 'ns-event-context'));
      $('events').append(card);
    }
    if (!events.length) $('events').append(el('p', 'No Cloudflare edge reachability changes recorded in the last 7 days.', 'ns-empty'));
    if (events.length > eventLimit) {
      const more = el('button', 'Load more changes (' + (events.length - eventLimit) + ' remaining)', 'ns-button ns-events-more'); more.type = 'button';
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

    const statusText = expired ? 'Current probe expired'
      : currentState === 'operational' ? 'Current probe: Reachable'
      : currentState === 'down' ? 'Current probe: Unreachable'
      : 'Current probe: No valid result';
    const ratioText = measured ? reachableSlots + ' / ' + measured + ' measured intervals reachable over the last 7 days' : 'No measured intervals yet';
    head.append(el('p', statusText + ' · ' + ratioText, 'ns-component-note'));

    const bars = el('div', undefined, 'ns-bars');
    bars.setAttribute('aria-label', groupTitle + ', last 7 days, 84 two-hour intervals');
    for (const d of mergedHistory) {
      const bar = el('button', undefined, 'ns-bar ' + (Object.hasOwn(labels, d.state) ? d.state : 'unknown')); bar.type = 'button';
      let detail;
      if (d.samples > 0 && Number.isFinite(d.availability)) {
        bar.classList.add('measured');
        bar.style.setProperty('--ns-bar-height', d.availability + '%');
        if (d.availability === 0) bar.classList.add('zero');
        detail = d.state === 'operational'
          ? 'Cloudflare edge reachable (at least one probe succeeded)'
          : 'Cloudflare edge unreachable (all probes failed)';
      } else if (d.monitorError && Number.isFinite(d.monitorError.at)) {
        const stages = {cadence: 'Saving the probe schedule', configuration: 'Reading probe configuration', measurement: 'Running probes', 'snapshot-write': 'Saving the result snapshot', 'history-write': 'Saving probe history', 'journal-write': 'Saving the probe journal'};
        const reasons = {timeout: 'Operation timed out', 'controller-unavailable': 'Probe controller unavailable', 'invalid-inventory': 'Invalid probe inventory', 'oversized-response': 'Controller response exceeded the size limit', 'storage-error': 'Storage error', 'invalid-json': 'Invalid response or configuration format', 'controller-authentication': 'Controller authentication failed', 'process-interrupted': 'Monitor process interrupted before the probe completed', 'unexpected-error': 'Unexpected error; diagnostic location saved in the probe journal'};
        bar.classList.add('monitor-error');
        detail = 'Monitor error; no valid results for this probe · Error recorded at ' + date(d.monitorError.at) + ' · ' + (stages[d.monitorError.stage] || 'Failure stage not recorded in the legacy journal') + ' · ' + (reasons[d.monitorError.reason] || 'Cause unconfirmed');
      } else if (d.startAt <= Date.now() && Date.now() < d.endAt && !d.checkedAt) {
        detail = 'Waiting for this probe' + (Number.isFinite(latest.nextCheckAt) && latest.nextCheckAt >= Date.now() && latest.nextCheckAt < d.endAt ? ' · Scheduled to start at ' + date(latest.nextCheckAt) : '');
      } else if (d.checkedAt) detail = 'The probe ran but returned no conclusive result';
      else detail = 'No probe record saved for this interval';
      const description = (labels[d.state] || labels.unknown) + ' · ' + date(d.startAt) + ' — ' + date(d.endAt) + ' (UTC+8) · ' + (d.checkedAt ? 'Probed at ' + date(d.checkedAt) + ' · ' : '') + detail;
      bar.title = description; bar.setAttribute('aria-label', description);
      const show = () => { $('history-detail').textContent = groupTitle + ' / ' + description; };
      for (const event of ['click', 'focus', 'pointerenter']) bar.addEventListener(event, show);
      bars.append(bar);
    }
    head.append(bars);
    const axis = el('div', undefined, 'ns-axis'); axis.append(el('span', date(mergedHistory[0].startAt)), el('span', '2 hours per bar · Now')); head.append(axis);
    section.append(head);
    $('components').append(section);

    const overallState = currentState === 'operational' && overviewSummary.hasDown ? 'degraded' : currentState;
    banner(overallState, expired
      ? 'Results are missing or older than 2 hours and 5 minutes. Check actual connectivity in your client.'
      : 'Sanitized checks from Shanghai. Public apps, servers, tunnels, CrowdSec defense, and Cloudflare edge reachability.');
    if ($('available')) $('available').textContent = reachableSlots;
    if ($('failed')) $('failed').textContent = unreachableSlots;
    if ($('unknown')) $('unknown').textContent = skippedSlots;
    $('latency-mode').textContent = latest.latencyMode === 'unified'
      ? 'Cloudflare edge latency shows the lowest reachable value from Shanghai using Clash/Mihomo URL Test (unified mode against gstatic HTTPS 204; falls back to the first request if the second fails). Actual client latency may differ.'
      : 'Unified latency mode is not confirmed for these results. Please wait for the next probe. Measurements are from Shanghai and may differ from your client.';
    $('updated').textContent = Number.isFinite(latest.checkedAt) ? 'Last edge probe: ' + date(latest.checkedAt) + ' (UTC+8)' : 'Awaiting the first probe';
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
    $('record-start').textContent = latest.startedAt ? 'Records started: ' + date(latest.startedAt) + ' (UTC+8).' : 'History will accumulate after the first completed probe.';
  }
  async function refresh() {
    if (busy) return;
    busy = true; $('refresh').disabled = true; $('connection').textContent = 'Updating…';
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(root.dataset.endpoint, {signal: controller.signal, mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error'});
      if (!response.ok) throw new Error('Unavailable');
      const data = await response.json();
      if (!valid(data)) throw new Error('Invalid status');
      latest = data; render(); $('connection').textContent = 'Overview every 5 min · Edge every 2 h';
    } catch {
      $('connection').textContent = 'Update failed; retrying automatically';
      if (latest) render();
      if (!latest || stale()) banner('unknown', 'The monitoring service is temporarily unreachable. This does not mean services or Cloudflare edge are unreachable.');
    } finally { clearTimeout(timer); busy = false; $('refresh').disabled = false; }
  }
  $('refresh').addEventListener('click', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (latest && stale()) render(); refresh(); } });
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
  // Expire displayed successes even while a refresh is in flight or unavailable.
  setInterval(() => { if (!document.hidden && latest && stale()) render(); }, 15000);
  refresh();
})();
