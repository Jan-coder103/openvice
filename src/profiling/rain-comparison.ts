import { resolutionMetrics } from './resolution.ts';
import { summarizeMilliseconds } from './index.ts';
import type { PerformanceTrace } from './trace.ts';

export const RAIN_COMPARISON_MODE = 'rain-comparison';
export const RAIN_COMPARISON_ORDER = ['original','revised','revised','original'] as const;
const warmupMs=3500, sampleMs=6000, settleMs=500;
type Style = typeof RAIN_COMPARISON_ORDER[number];

export function createRainComparison(host: HTMLElement, trace: PerformanceTrace, canvas: HTMLCanvasElement,
  ready: () => boolean, setStyle: (style:Style)=>void, settings: ()=>object) {
  const page=host.ownerDocument, win=page.defaultView!;
  const panel=page.createElement('section'), heading=page.createElement('h2'), info=page.createElement('p');
  const status=page.createElement('p'), summary=page.createElement('output');
  const stop=page.createElement('button'), download=page.createElement('button');
  panel.id='scene-profiling';
  heading.textContent='Rain comparison';
  info.textContent='Fixed gas-station view, High and steady rain. Keep the tab focused and its size fixed.';
  status.id='profiling-status'; status.role='status';
  summary.style.whiteSpace='pre-line';
  stop.textContent='Cancel benchmark';
  download.textContent='Download benchmark JSON'; download.hidden=true;
  panel.append(heading,info,status,summary,stop,' ',download); host.after(panel);

  const dimensions=()=>[canvas.width,canvas.height,win.devicePixelRatio || 1];
  let initial: number[] | undefined;
  let index=0, since:number|undefined, time=0;
  let phase:'preparing'|'warmup'|'recording'|'settling'|'complete'|'cancelled'='preparing';
  const runs: Array<{ style:Style; metrics:ReturnType<typeof resolutionMetrics>; scene:object;
    cpuRainMs:ReturnType<typeof summarizeMilliseconds>; trace:ReturnType<PerformanceTrace['report']> }>=[];
  const show=(message:string)=>{status.dataset.phase=phase; status.textContent=message;};
  const label=()=>`${RAIN_COMPARISON_ORDER[index]} · run ${index+1} of 4`;
  const cancel=(reason:string)=>{
    if (phase==='complete'||phase==='cancelled') return;
    trace.stop(); phase='cancelled'; show(reason); stop.hidden=true;
  };
  const blur=()=>cancel('Window lost focus. Reload with the game in the foreground.');
  const visibility=()=>{if(page.hidden) blur();};
  win.addEventListener('blur',blur); page.addEventListener('visibilitychange',visibility);
  stop.addEventListener('click',()=>cancel('Benchmark cancelled.'));
  setStyle(RAIN_COMPARISON_ORDER[0]); show('Waiting for terrain…');
  download.addEventListener('click',()=>{
    if (phase!=='complete') return;
    const url=URL.createObjectURL(new Blob([JSON.stringify({format:'openvice-rain-comparison-v1',
      scene:'fuel-station-canopy', order:RAIN_COMPARISON_ORDER, warmupMs, sampleMs,
      backend:runs[0]?.trace.backend, quality:'high', drawingBuffer:initial?.slice(0,2),
      pixelRatio:initial?.[2], userAgent:win.navigator.userAgent, runs,
      notes:['Matched fixed camera and steady rain. Live agents and audio are disabled in this diagnostic.',
        'Both variants use the same render program, with new effects disabled for the reference. Warm-up and transitions are excluded.',
        'FPS counts animation callbacks; CPU rain and GPU timings are separate. Missing GPU samples are not zero.'] })],
    {type:'application/json'}));
    const a=page.createElement('a'); a.href=url; a.download='openvice-rain-comparison.json'; a.click();
    win.setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  return {
    seconds:()=>time,
    cancel,
    tick(now:number) {
      if (phase==='complete'||phase==='cancelled') return;
      if (page.hidden) {blur();return;}
      if (initial?.some((value,i)=>value!==dimensions()[i])) {cancel('Drawing buffer or pixel ratio changed. Reload at a fixed size.');return;}
      since??=now;
      if (phase==='preparing') {
        if (!ready()) {if(now-since>30_000) cancel('Terrain was not ready in time.');return;}
        initial=dimensions(); since=now; phase='warmup'; show(`Warming up ${label()}…`);
      } else if (phase==='warmup'&&now-since>=warmupMs) {
        trace.start(); phase='recording'; since=now; show(`Measuring ${label()}…`);
      } else if (phase==='recording'&&now-since>=sampleMs) {
        trace.stop(); phase='settling'; since=now;
      } else if (phase==='settling'&&now-since>=settleMs) {
        const sample=trace.report();
        if (!sample.frames.some(frame=>frame.nextFrameMs!==null)) {cancel('Not enough frames.');return;}
        runs.push({style:RAIN_COMPARISON_ORDER[index]!,metrics:resolutionMetrics(sample.frames),
          scene:settings(),cpuRainMs:summarizeMilliseconds(sample.frames.flatMap(frame=>frame.cpuMs['rain-effects']??[])),trace:sample});
        if (++index===RAIN_COMPARISON_ORDER.length) {
          phase='complete'; stop.hidden=true; download.hidden=false;
          summary.textContent=runs.map(({style,metrics})=>`${style} · ${metrics.fps} FPS · p95 ${metrics.intervalsMs?.p95} ms`).join('\n');
          show('Comparison complete'); return;
        }
        setStyle(RAIN_COMPARISON_ORDER[index]!); phase='warmup'; since=now; show(`Warming up ${label()}…`);
      }
      time=phase==='recording' ? (now-since)/1000 : phase==='settling' ? sampleMs/1000 : (now-since)/1000;
    },
    dispose() {
      cancel('Benchmark stopped.');
      win.removeEventListener('blur',blur); page.removeEventListener('visibilitychange',visibility); panel.remove();
    },
  };
}
