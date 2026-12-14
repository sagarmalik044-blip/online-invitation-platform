import fs from 'node:fs';
import { chromium } from 'playwright-core';
const tag = process.argv[2] || 'measure';
const base = (process.argv[3] || 'http://localhost:5300').replace(/\/$/, '');
const out = 'C:/Users/sagar/Downloads/ih-worktrees/copy1-evidence/' + tag + '-elements.json';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
await page.goto(base + '/', { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
const sels = ['.hero-sub', '.hero-rule', '#hero', '#templates-title', '#templates', '.inside-intro', '.inside-intro p', '#inside', '.story-head span:last-child', '#how-it-works', '.story-step.step-1 .step-body p', '.story-step.step-2 .step-body p', '.story-step.step-3 .step-body p', '#plans', '.plans-head', '.plans-head h3', '.plans-head p', '.plan-classic', '.plan-signature', '.plan-atelier', '.plan-classic .plan-body', '.plan-signature .plan-body', '.plan-atelier .plan-body', '.plan-classic .plan-features', '.plan-signature .plan-features', '.plan-atelier .plan-features', '.plan-classic .plan-ctas', '.plan-signature .plan-ctas', '.plan-atelier .plan-ctas', '#atelier', '.atelier-head', '#atelier-title', '.atelier-lead', '.atelier-stops', '.atelier-stops li:nth-child(1)', '.atelier-stops li:nth-child(2)', '.atelier-stops li:nth-child(3)', '.site-footer', '.footer-brand p.font-poppins', '.footer-contact'];
const data = await page.evaluate((sels) => {
  const res = {};
  for (const s of sels) {
    const el = document.querySelector(s);
    res[s] = el ? { h: Math.round(el.getBoundingClientRect().height * 100) / 100, text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140) } : null;
  }
  return res;
}, sels);
fs.writeFileSync(out, JSON.stringify(data, null, 2));
console.log(JSON.stringify(data, null, 1));
await browser.close();
