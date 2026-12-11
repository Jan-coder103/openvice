type TimerExtension = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
type Sink = (renderMs: number) => void;

// One outstanding whole-render timer, sampled every eight recorded frames.
// WebGL elapsed queries cannot nest: don't label this a main or shadow pass.
export function createWebGlTiming(gl: WebGL2RenderingContext) {
  let ext: TimerExtension | null | undefined;
  let pending: { query: WebGLQuery; sink: Sink; age: number } | undefined;
  let frame = 0, recording = -1;
  const forget = () => {
    if (pending) gl.deleteQuery(pending.query);
    pending = undefined;
  };
  function render(sink: Sink, submit: () => void, available: (value: boolean) => void, generation = 0) {
    if (generation !== recording) { forget(); frame = 0; recording = generation; }
    if (ext === undefined) {
      ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExtension | null;
    }
    const timer = ext;
    available(timer !== null && !gl.isContextLost());
    if (!timer || gl.isContextLost()) { forget(); submit(); return; }
    if (pending) {
      if (++pending.age > 120) forget();
      else if (gl.getQueryParameter(pending.query, gl.QUERY_RESULT_AVAILABLE)) {
        const { query, sink: save } = pending;
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) {
          const ns = gl.getQueryParameter(query, gl.QUERY_RESULT);
          if (typeof ns === 'number' && Number.isFinite(ns) && ns >= 0) save(ns / 1e6);
        }
        forget();
      }
    }
    if (frame++ % 8 !== 0 || pending || gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY) ||
      gl.getParameter(timer.GPU_DISJOINT_EXT)) { submit(); return; }
    const query = gl.createQuery();
    if (!query) { submit(); return; }
    gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    let completed = false;
    try {
      submit();
      completed = true;
    } finally {
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      if (completed) pending = { query, sink, age: 0 };
      else gl.deleteQuery(query);
    }
  }
  return { render, idle() { if (pending) forget(); }, dispose: forget };
}
