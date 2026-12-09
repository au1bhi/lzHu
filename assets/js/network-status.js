(() => {
  'use strict';
  const root = document.getElementById('network-status');
  if (!root) return;
  const $ = id => document.getElementById('ns-' + id);
  const historySlots = 84;
  const groupTitle = 'Cloudflare Edge';
  const labels = {operational: 'Accept', degraded: 'Partial', down: 'Time Limit Exceed', unknown: 'Skipped', stale: 'Skipped'};
  const meanings = {operational: 'At least one Cloudflare edge probe succeeded', down: 'All Cloudflare edge probes failed (timeout or connection error)', unknown: 'No valid probe record', stale: 'Probe results have expired'};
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
  function pill(state) {
    const shown = state === 'operational' || state === 'down' ? state : 'unknown';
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
    const shown = state === 'operational' || state === 'down' ? state : 'unknown';
    $('banner').className = 'ns-banner ' + shown;
    $('headline').textContent = shown === 'operational' ? 'Accept · Cloudflare edge is reachable' : shown === 'down' ? 'Time Limit Exceed · Cloudflare edge is unreachable' : 'Skipped · No valid probe results';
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

    banner(currentState, expired
      ? 'Results are missing or older than 2 hours and 5 minutes. Check actual connectivity in your client.'
      : 'Based on Shanghai probes. Marked reachable whenever at least one Cloudflare edge path succeeds.');
    $('available').textContent = reachableSlots;
    $('failed').textContent = unreachableSlots;
    $('unknown').textContent = skippedSlots;
    $('latency-mode').textContent = latest.latencyMode === 'unified'
      ? 'Latency shows the lowest reachable value from Shanghai using Clash/Mihomo URL Test (unified mode against gstatic HTTPS 204; falls back to the first request if the second fails). Actual client latency may differ.'
      : 'Unified latency mode is not confirmed for these results. Please wait for the next probe. Measurements are from Shanghai and may differ from your client.';
    $('updated').textContent = Number.isFinite(latest.checkedAt) ? 'Last probe: ' + date(latest.checkedAt) + ' (UTC+8)' : 'Awaiting the first probe';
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
      latest = data; render(); $('connection').textContent = 'Probes every 2 hours · Results sync automatically';
    } catch {
      $('connection').textContent = 'Update failed; retrying automatically';
      if (latest) render();
      if (!latest || stale()) banner('unknown', 'The monitoring service is temporarily unreachable. This does not mean Cloudflare edge is unreachable.');
    } finally { clearTimeout(timer); busy = false; $('refresh').disabled = false; }
  }
  $('refresh').addEventListener('click', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (latest && stale()) render(); refresh(); } });
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
  // Expire displayed successes even while a refresh is in flight or unavailable.
  setInterval(() => { if (!document.hidden && latest && stale()) render(); }, 15000);
  refresh();
})();
