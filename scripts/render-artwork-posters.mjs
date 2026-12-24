// Renders the still posters each project card shows before WebGPU starts, or
// instead of it. Run after changing a scene or a poster time in
// src/scripts/artwork-shader.js:
//
//   bunx --bun playwright@1 install chromium   (once, if no Chromium is around)
//   node scripts/render-artwork-posters.mjs
//
// Chromium's software WebGPU (SwiftShader) draws into an offscreen texture, so
// this needs no GPU and gives the same pixels as the page.
import fs from 'node:fs';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { scenes, posterTimes, shader } from '../src/scripts/artwork-shader.js';

// The card colors from .grid-artwork in site.css: [ink, paper] per theme.
const themes = { light: ['#292825', '#f1f0ed'], dark: ['#dddddd', '#101010'] };
// Card height at 1x, wide enough that a height-fitted poster covers even the
// case-study banner. Browsers with WebGPU swap it for the live field at once.
const width = 918, height = 270, cell = Math.min(Math.max(270 / 38, 6), 9);

export async function launch() {
  const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan'] });
  const page = await browser.newPage();
  // WebGPU needs a secure context; serve an empty page from a made-up origin.
  await page.route('https://artwork.local/', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('https://artwork.local/');
  return { browser, page };
}

export function renderField(page, options) {
  return page.evaluate(async ({ shader, scene, time, colors, width, height, cell, mouse = [0, 0], hover = 0 }) => {
    const device = await (await navigator.gpu.requestAdapter()).requestDevice();
    const module = device.createShaderModule({ code: shader });
    const errors = (await module.getCompilationInfo()).messages.filter(m => m.type === 'error');
    if (errors.length) throw new Error(errors.map(m => `${m.lineNum}:${m.linePos} ${m.message}`).join('\n'));
    const pipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] } });
    const buffer = device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, new Float32Array([...colors, width, height, ...mouse, time, hover, scene, cell]));
    const texture = device.createTexture({ size: [width, height], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
    const rowBytes = Math.ceil(width * 4 / 256) * 256;
    const read = device.createBuffer({ size: rowBytes * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: texture.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }] }));
    pass.draw(3);
    pass.end();
    encoder.copyTextureToBuffer({ texture }, { buffer: read, bytesPerRow: rowBytes }, [width, height]);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const padded = new Uint8Array(read.getMappedRange());
    const pixels = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) pixels.set(padded.subarray(y * rowBytes, y * rowBytes + width * 4), y * width * 4);
    device.destroy();
    let binary = '';
    for (let i = 0; i < pixels.length; i += 0x8000) binary += String.fromCharCode(...pixels.subarray(i, i + 0x8000));
    return btoa(binary);
  }, { shader, ...options }).then(base64 => Buffer.from(base64, 'base64'));
}

export const toColors = ([ink, paper]) => [ink, paper].flatMap(hex => [...hex.slice(1).match(/../g).map(n => parseInt(n, 16) / 255), 1]);

if (import.meta.url === `file://${process.argv[1]}`) {
  const { browser, page } = await launch();
  fs.mkdirSync('public/artwork', { recursive: true });
  for (const [slug, scene] of Object.entries(scenes)) {
    for (const [theme, colors] of Object.entries(themes)) {
      const pixels = await renderField(page, { scene, time: posterTimes[scene], colors: toColors(colors), width, height, cell });
      const file = `public/artwork/${slug}-${theme}.webp`;
      await sharp(pixels, { raw: { width, height, channels: 4 } }).removeAlpha().webp({ quality: 82, smartSubsample: true }).toFile(file);
      console.log(file, fs.statSync(file).size);
    }
  }
  await browser.close();
}
