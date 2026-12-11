import type { PerformanceTrace } from '../profiling/trace.ts';

export function createPerformancePanel(page: Document, trace: PerformanceTrace) {
  const panel = page.createElement('div');
  panel.className = 'performance-diagnostics';
  const button = page.createElement('button');
  button.type = 'button';
  const download = page.createElement('button');
  download.type = 'button';
  download.textContent = 'Export performance trace';
  const status = page.createElement('p');
  status.setAttribute('role', 'status');
  const spikeList = page.createElement('ol');
  spikeList.className = 'performance-spikes';
  spikeList.setAttribute('aria-label', 'Slowest frame intervals');
  panel.append(button, ' ', download, status, spikeList);
  function update() {
    button.textContent = trace.active() ? 'Stop performance recording' : 'Record performance (30 s)';
    download.hidden = trace.active() || !trace.started();
    status.textContent = trace.active() ? 'Recording continues with F3 closed.'
      : trace.started() ? 'Recording ready to export.' : 'CPU and supported GPU measurements are recorded only on request.';
    spikeList.replaceChildren();
    if (!trace.active() && trace.started()) {
      const report = trace.report();
      const spikes = report.frames.filter(frame => frame.nextFrameMs !== null)
        .sort((a, b) => b.nextFrameMs! - a.nextFrameMs!).slice(0, 5);
      if (spikes.length) status.textContent += ` P95 ${report.intervalsMs.p95} ms · P99 ${report.intervalsMs.p99} ms.`;
      if (report.gpuTiming.status !== 'sampled') status.textContent += ' GPU pass times unavailable in this capture.';
      for (const { startMs, nextFrameMs } of spikes) {
        const row = page.createElement('li');
        const end = startMs + nextFrameMs!;
        const tags = [...new Set(report.events.filter(event => event.startMs < end
          && event.startMs + (event.durationMs ?? 0) >= startMs).map(event => event.kind))];
        row.textContent = `${nextFrameMs} ms at ${(startMs / 1000).toFixed(2)} s${tags.length ? ' · ' + tags.join(', ') : ''}`;
        spikeList.append(row);
      }
    }
  }
  button.addEventListener('click', () => { if (trace.active()) trace.stop(); else trace.start(); update(); });
  download.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(trace.report())], { type: 'application/json' }));
    const anchor = page.createElement('a');
    anchor.href = url;
    anchor.download = 'openvice-performance-trace.json';
    anchor.click();
    page.defaultView?.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  });
  update();
  return { panel, update };
}
