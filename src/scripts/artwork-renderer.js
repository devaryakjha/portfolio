import { scenes, posterTimes, shader } from './artwork-shader.js';

// Draws every card from one device and one pipeline. Returns the function that
// restarts the frame loop, or nothing when WebGPU is unavailable.
export async function start(artworks) {
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'low-power' });
  if (!adapter) return;
  const device = await adapter.requestDevice();
  const format = navigator.gpu.getPreferredCanvasFormat();
  const module = device.createShaderModule({ code: shader });
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs', targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, last = 0, lost = false;
  const wake = () => { if (!frame && !lost) frame = requestAnimationFrame(tick); };
  const states = artworks.map(el => {
    const canvas = document.createElement('canvas');
    canvas.className = 'art-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    el.prepend(canvas);
    const context = canvas.getContext('webgpu');
    context.configure({ device, format, alphaMode: 'opaque' });
    const buffer = device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const bindGroup = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }] });
    const scene = scenes[el.dataset.artwork] ?? 6;
    const state = { el, canvas, context, buffer, bindGroup, scene, time: posterTimes[scene], hover: 0, hoverTarget: 0, mouse: [0, 0], mouseTarget: [0, 0], colors: [], dirty: true, cell: 7 };
    new ResizeObserver(() => { resize(state); state.dirty = true; wake(); }).observe(el);
    const point = event => {
      const rect = el.getBoundingClientRect();
      state.mouseTarget = [(event.clientX - rect.left - rect.width / 2) / (rect.height / 2), -(event.clientY - rect.top - rect.height / 2) / (rect.height / 2)];
    };
    el.addEventListener('pointerenter', event => { point(event); if (state.hover < .05) state.mouse = state.mouseTarget; state.hoverTarget = 1; wake(); });
    el.addEventListener('pointermove', event => { point(event); wake(); });
    el.addEventListener('pointerleave', () => { state.hoverTarget = 0; wake(); });
    const link = el.closest('a');
    link?.addEventListener('focus', () => { state.mouseTarget = [0, 0]; state.hoverTarget = link.matches(':focus-visible') ? 1 : 0; wake(); });
    link?.addEventListener('blur', () => { state.hoverTarget = 0; wake(); });
    readColors(state);
    resize(state);
    return state;
  });
  const recolor = () => { for (const state of states) { readColors(state); state.dirty = true; } wake(); };
  new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolor);
  // A lost device (driver reset, GPU process crash) hands the cards back to their posters.
  device.lost.then(() => { lost = true; for (const state of states) { state.canvas.remove(); state.el.removeAttribute('data-gpu'); } });
  reduced.addEventListener('change', () => { for (const state of states) { state.time = posterTimes[state.scene]; state.dirty = true; } wake(); });

  const uniforms = new Float32Array(16);
  function draw(state) {
    const { canvas, colors } = state;
    if (!canvas.width || !canvas.height) return;
    uniforms.set(colors, 0);
    uniforms.set([canvas.width, canvas.height, ...state.mouse, state.time, state.hover, state.scene, state.cell], 8);
    device.queue.writeBuffer(state.buffer, 0, uniforms);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: state.context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, state.bindGroup);
    pass.draw(3);
    pass.end();
    device.queue.submit([encoder.finish()]);
    state.dirty = false;
    // The canvas presents with this frame; the poster under it fades out as it does.
    state.el.setAttribute('data-gpu', '');
  }

  function tick(now) {
    frame = 0;
    const dt = last ? Math.min(now - last, 50) / 1000 : 0;
    last = now;
    let busy = false;
    for (const state of states) {
      const running = state.el.hasAttribute('data-motion-running') && !reduced.matches;
      if (running) {
        const k = 1 - Math.exp(-dt * 7);
        state.hover += (state.hoverTarget - state.hover) * k;
        state.mouse = state.mouse.map((m, i) => m + (state.mouseTarget[i] - m) * k);
        state.time += dt * (1 + .35 * state.hover);
        draw(state);
        busy = true;
      } else if (state.dirty) draw(state);
    }
    if (busy) frame = requestAnimationFrame(tick);
    else last = 0;
  }
  wake();
  return wake;
}

function resize(state) {
  const rect = state.el.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  state.canvas.width = Math.max(1, Math.round(rect.width * dpr));
  state.canvas.height = Math.max(1, Math.round(rect.height * dpr));
  state.cell = Math.min(Math.max(rect.height / 38, 6), 9) * dpr;
}

function readColors(state) {
  const style = getComputedStyle(state.el);
  const rgb = value => (value.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(n => +n / 255);
  state.colors = [...rgb(style.color), 1, ...rgb(style.backgroundColor), 1];
}
