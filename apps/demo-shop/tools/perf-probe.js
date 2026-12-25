// Injected before the page scripts. Black-box WebGL probe: wraps the context, so it measures any
// build (old or new) the same way. Counts draw calls, triangles and texture bytes, and times each
// animation frame on the CPU (callback duration) and GPU (EXT_disjoint_timer_query_webgl2).
(() => {
  const P = (window.__perf = {
    on: false,
    frames: [],
    textureBytes: 0,
    renderer: "",
    reset() {
      this.frames = [];
    },
  });
  let cur = null;
  let gl = null;
  let ext = null;
  const pending = [];
  const sizes = new Map();
  const bound = new Map();
  const proto = WebGL2RenderingContext.prototype;
  const G = WebGL2RenderingContext;

  const tris = (mode, count, n) =>
    (mode === G.TRIANGLES ? count / 3 : mode === G.TRIANGLE_STRIP ? count - 2 : 0) * n;
  const wrap = (name, before) => {
    const original = proto[name];
    proto[name] = function (...a) {
      before.call(this, a);
      return original.apply(this, a);
    };
  };
  const draw = (mode, count, n) => {
    if (!cur) return;
    cur.calls++;
    cur.tris += tris(mode, count, n);
  };
  wrap("drawElements", (a) => draw(a[0], a[1], 1));
  wrap("drawArrays", (a) => draw(a[0], a[2], 1));
  wrap("drawElementsInstanced", (a) => draw(a[0], a[1], a[4]));
  wrap("drawArraysInstanced", (a) => draw(a[0], a[2], a[3]));

  const BPP = new Map([
    [G.RGBA16F, 8],
    [G.RGBA32F, 16],
    [G.R11F_G11F_B10F, 4],
    [G.R8, 1],
    [G.RGB16F, 6],
    [G.RG16F, 4],
    [G.R16F, 2],
  ]);
  const setSize = (key, bytes) => {
    P.textureBytes += bytes - (sizes.get(key) ?? 0);
    sizes.set(key, bytes);
  };
  wrap("bindTexture", (a) => bound.set("tex", a[1]));
  wrap("bindRenderbuffer", (a) => bound.set("rb", a[1]));
  wrap("texStorage2D", (a) => {
    const mips = a[1] > 1 ? 4 / 3 : 1;
    const faces = a[0] === G.TEXTURE_CUBE_MAP ? 6 : 1;
    setSize(bound.get("tex"), a[3] * a[4] * (BPP.get(a[2]) ?? 4) * mips * faces);
  });
  wrap("texImage2D", (a) => {
    if (a.length === 9 && a[1] === 0) {
      setSize(bound.get("tex"), a[3] * a[4] * (BPP.get(a[2]) ?? 4));
    } else if (a.length === 6 && a[1] === 0 && a[5]) {
      setSize(bound.get("tex"), (a[5].width ?? 0) * (a[5].height ?? 0) * 4);
    }
  });
  wrap("renderbufferStorage", (a) => setSize(bound.get("rb"), a[2] * a[3] * (BPP.get(a[1]) ?? 4)));
  wrap("renderbufferStorageMultisample", (a) =>
    setSize(bound.get("rb"), a[1] * a[3] * a[4] * (BPP.get(a[2]) ?? 4)),
  );
  wrap("deleteTexture", (a) => a[0] && setSize(a[0], 0));
  wrap("deleteRenderbuffer", (a) => a[0] && setSize(a[0], 0));

  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const c = getContext.call(this, kind, ...rest);
    if (kind === "webgl2" && c && this.isConnected) {
      gl = c;
      ext = c.getExtension("EXT_disjoint_timer_query_webgl2");
      const info = c.getExtension("WEBGL_debug_renderer_info");
      P.renderer = info ? c.getParameter(info.UNMASKED_RENDERER_WEBGL) : "";
    }
    return c;
  };

  const poll = () => {
    if (!gl || !ext) return;
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (pending.length) {
      const p = pending[0];
      if (!gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) break;
      p.frame.gpu = disjoint ? null : gl.getQueryParameter(p.q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(p.q);
      pending.shift();
    }
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) =>
    raf((t) => {
      if (!P.on || cur) return cb(t);
      poll();
      cur = { t, cpu: 0, gpu: null, calls: 0, tris: 0 };
      let q = null;
      if (gl && ext) {
        q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      }
      const start = performance.now();
      try {
        cb(t);
      } finally {
        const frame = cur;
        frame.cpu = performance.now() - start;
        cur = null;
        if (q) gl.endQuery(ext.TIME_ELAPSED_EXT);
        // Only frames that drew count: unrelated rAF callbacks are dropped.
        if (frame.calls > 0) {
          P.frames.push(frame);
          if (q) pending.push({ q, frame });
        } else if (q) gl.deleteQuery(q);
      }
    });
})();
