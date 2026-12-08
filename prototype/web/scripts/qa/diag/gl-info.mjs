// Reads the WebGL capabilities that decide how a shader program's first use behaves: whether the browser offers
// KHR_parallel_shader_compile (then three's compileAsync can wait without blocking) and which renderer is behind it.
//   node scripts/qa/diag/gl-info.mjs [url]
import { launch, newPage } from '../../harness/lib/browser.mjs';

const [url = 'http://localhost:5180/'] = process.argv.slice(2);
const browser = await launch();
const { page, context } = await newPage(browser, 'desk-1x');
await page.goto(url, { waitUntil: 'commit', timeout: 90000 });
await page.waitForFunction(() => !!window.__ihMeasure, null, { timeout: 60000 });
const info = await page.evaluate(() => {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2');
  const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return {
    renderer: gl && dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null,
    parallel: !!(gl && gl.getExtension('KHR_parallel_shader_compile')),
    extensions: gl ? gl.getSupportedExtensions().filter((e) => /shader|parallel|timer|KHR/i.test(e)) : [],
  };
});
console.log(JSON.stringify(info, null, 1));
await context.close();
await browser.close();
