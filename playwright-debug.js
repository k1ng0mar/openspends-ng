// Debug script to see what's on the page
const { chromium } = require('playwright');

const BASE_URL = 'https://openspends-ng.vercel.app';

(async () => {
  const browser = await chromium.launch({
    executablePath: '/snap/bin/chromium',
    headless: true,
  });

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(5000);

  // Check all h1-h3 text
  for (const tag of ['h1', 'h2', 'h3']) {
    const els = await page.locator(tag).all();
    for (const el of els) {
      console.log(`${tag}: "${await el.innerText()}"`);
    }
  }

  // Check all links
  const links = await page.locator('a').all();
  for (const link of links) {
    const text = await link.innerText();
    if (text) console.log(`Link: "${text.slice(0, 60)}"`);
  }

  // Check page body first 2000 chars
  const body = await page.innerText('body');
  console.log('\n=== BODY (first 1500 chars) ===');
  console.log(body.slice(0, 1500));

  console.log('\n=== ERRORS ===');
  errors.forEach(e => console.log(`  ${e.slice(0, 200)}`));

  await browser.close();
})();
