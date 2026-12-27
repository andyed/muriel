// Optional desktop verification of a generated offline review.
// node tests/blender-browser.mjs REVIEW_DIR PROJECT_WITH_PLAYWRIGHT [browser-channel]
import { strict as assert } from 'node:assert';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [dir, project, channel] = process.argv.slice(2);
const { chromium } = createRequire(resolve(project,'package.json'))('playwright');
const browser = await chromium.launch({ channel, headless: true });
try {
  const report = JSON.parse(readFileSync(resolve(dir,'report.json')));
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()); });
  await page.goto(pathToFileURL(resolve(dir,'review.html')).href);
  const verify = async name => {
    const issues = await page.evaluate(() => {
      const problems = [];
      function luminance(rgb) {
        const [r,g,b] = rgb.match(/\d+/g).slice(0,3).map(channel => {
          const v = Number(channel)/255;
          return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4;
        });
        return .2126*r + .7152*g + .0722*b;
      }
      if (document.documentElement.scrollWidth > innerWidth) problems.push('horizontal overflow');
      for (const el of document.querySelectorAll('input,select,button,td,th,span,p,output')) {
        if (!el.getClientRects().length) continue;
        const {width, height} = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        if (el.matches('input,select,button') && (width < 40 || height < 40))
          problems.push(el.id + ' target ' + width + ' × ' + height);
        let bg = el;
        while (bg.parentElement && getComputedStyle(bg).backgroundColor === 'rgba(0, 0, 0, 0)')
          bg = bg.parentElement;
        const fgL = luminance(style.color), bgL = luminance(getComputedStyle(bg).backgroundColor);
        if (!el.matches('input') && (Math.max(fgL,bgL)+.05)/(Math.min(fgL,bgL)+.05) < 8)
          problems.push(el.textContent + ' contrast');
        if (parseFloat(style.fontSize) < 16 || +style.fontWeight < 500) problems.push(el.id + ' type');
      }
      if (!document.querySelector('#problem').hidden) problems.push(document.querySelector('#problem').textContent);
      return problems;
    });
    if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: resolve(process.env.SCREENSHOT_DIR,name + '.png'), fullPage: true });
    assert.deepEqual(issues, [], name);
  };
  await verify('both');
  const canvas = page.locator('#orbit');
  await page.click('#after');
  const start = await canvas.screenshot();
  await canvas.press('ArrowLeft');
  const rotated = await canvas.screenshot();
  assert.notDeepEqual(rotated, start, 'keyboard orbit changed the view');
  await page.click('#before');
  assert.notDeepEqual(await canvas.screenshot(), rotated, 'revision changed the model');
  await page.click('#after');
  assert.deepEqual(await canvas.screenshot(), rotated, 'switch kept the shared camera');
  await page.click('#reset');
  assert.deepEqual(await canvas.screenshot(), start, 'reset restores framing');
  await page.click('#play');
  await page.waitForFunction(() => +document.querySelector('#frame').value > 1);
  await page.keyboard.press('Escape');
  const paused = await page.inputValue('#frame');
  await page.waitForTimeout(125);
  assert.equal(await page.inputValue('#frame'), paused);
  await page.focus('#frame');
  await page.keyboard.press('End');
  assert.equal(+await page.inputValue('#frame'), report.frameCount-1);
  await verify('flyby');
  assert.equal(await page.isVisible('#checks'), !!report.alignment);
  if (report.alignment) {
    await page.focus('#checks');
    await page.keyboard.press('Enter');
    await verify('alignment');
    const failures = report.alignment.checks.filter(c => !c.pass);
    assert.equal(await page.locator('#gaps tr').count(), report.alignment.checks.length + 1);
    assert.equal(await page.locator('#gaps .failed').count(), failures.length);
    if (failures.length) assert.match(await page.textContent('#gaps tr:nth-child(2)'), /Fail/);
  }
  await page.click('#metrics');
  await verify('costs');
  assert.match(await page.textContent('#audit'), /WebGL confirmed/);
  if (report.map?.imageSha256) {
    await page.click('#aerial');
    await verify('map');
    const marked = await page.locator('#plan').screenshot();
    await page.click('#toggle');
    assert.notDeepEqual(await page.locator('#plan').screenshot(), marked, 'map toggles');
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#model');
  await page.click('#both');
  await page.selectOption('#view',report.views.at(-1).id);
  await verify('mobile');
  if (report.captureSha256) {
    await page.click('#capture');
    await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
    await verify('captures');
  }
  await page.click('#metrics');
  await verify('mobile-costs');
  if (report.alignment) {
    const touch = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await touch.goto(page.url());
    await touch.tap('#checks');
    assert.ok(await touch.isVisible('#summary'));
    await touch.tap('#model');
    assert.ok(await touch.isVisible('#orbit'));
    await touch.close();
    await page.click('#checks');
    await verify('mobile-alignment');
  }
  assert.deepEqual(errors, []);
  console.log('Passed offline review, shared camera, keyboard, playback, controls and narrow layout', report.title);
} finally { await browser.close(); }
