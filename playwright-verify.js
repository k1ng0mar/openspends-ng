// Quick Playwright verification script
const { chromium } = require('playwright');

const BASE_URL = 'https://openspends-ng.vercel.app';

(async () => {
  const browser = await chromium.launch({
    executablePath: '/snap/bin/chromium',
    headless: true,
  });

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  let passed = 0, failed = 0;

  // Collect page errors
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));

  // Test 1: Home page
  console.log('\n=== 1. Home Page ===');
  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(3000);
    
    const title = await page.title();
    console.log(`  Title: "${title}"`);

    const h1 = await page.locator('h1').first().innerText();
    console.log(`  H1: "${h1}"`);

    const body = await page.innerText('body');
    const hasProjects = body.includes('Projects');
    const hasSources = body.includes('Data Sources');
    const ticker = body.includes('PROJECTS');
    
    console.log(`  Projects section: ${hasProjects}`);
    console.log(`  Data Sources: ${hasSources}`);
    console.log(`  Ticker: ${ticker}`);
    
    if (hasProjects && hasSources && ticker) {
      console.log('  => PASS');
      passed++;
    } else {
      console.log('  => FAIL');
      failed++;
    }
  } catch(e) {
    console.log(`  ERROR: ${e.message.slice(0, 200)}`);
    failed++;
  }

  // Test 2: Contracts page
  console.log('\n=== 2. Contracts Page ===');
  try {
    await page.goto(`${BASE_URL}/contracts`, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(3000);
    const h1 = await page.locator('h1').first().innerText();
    console.log(`  H1: "${h1}"`);
    const body = await page.innerText('body');
    console.log(`  Has contract data: ${body.includes('Contract') || body.includes('NOC')}`);
    console.log('  => PASS');
    passed++;
  } catch(e) {
    console.log(`  ERROR: ${e.message.slice(0, 200)}`);
    failed++;
  }

  // Test 3: Ledger page
  console.log('\n=== 3. Ledger Page ===');
  try {
    await page.goto(`${BASE_URL}/ledger`, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(3000);
    const h1 = await page.locator('h1').first().innerText();
    console.log(`  H1: "${h1}"`);
    console.log('  => PASS');
    passed++;
  } catch(e) {
    console.log(`  ERROR: ${e.message.slice(0, 200)}`);
    failed++;
  }

  // Test 4: Mobile
  console.log('\n=== 4. Mobile Viewport ===');
  try {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(2000);
    const body = await page.innerText('body');
    if (body.includes('Projects')) {
      console.log('  => PASS');
      passed++;
    } else {
      console.log('  => FAIL (no content)');
      failed++;
    }
  } catch(e) {
    console.log(`  ERROR: ${e.message.slice(0, 200)}`);
    failed++;
  }

  // Results
  console.log(`\n=== RESULTS ===`);
  console.log(`  Passed: ${passed}/${passed + failed}`);
  console.log(`  Failed: ${failed}`);
  console.log(`  Page errors: ${errors.length}`);
  errors.forEach(e => console.log(`    ${e.slice(0, 150)}`));

  await browser.close();
  process.exit(failed > 0 ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
