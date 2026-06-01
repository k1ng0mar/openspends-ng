// Playwright verification script for OpenSpends NG
// Run: node playwright-verify.mjs
import { chromium } from '@playwright/test';

const BASE_URL = 'https://openspends-ng.vercel.app';
const SCREENSHOT = '/tmp/openspends-verify.png';

async function main() {
  const browser = await chromium.launch({
    executablePath: '/snap/bin/chromium',
    headless: true,
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });

  const errors = [];
  let passed = 0;
  let failed = 0;

  const page = await context.newPage();
  page.on('pageerror', (err) => {
    errors.push(err.message);
    console.log(`  [PAGE ERROR] ${err.message.slice(0, 150)}`);
  });

  // Test 1: Home page loads
  console.log('\n=== TEST 1: Home page loads ===');
  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(3000);

    const title = await page.title();
    console.log(`  Title: ${title}`);

    const h1 = await page.locator('h1').first().innerText();
    console.log(`  H1: ${h1}`);

    const bodyText = await page.innerText('body');
    const checks = [
      bodyText.includes('Projects Tracked'),
      bodyText.includes('Data Sources'),
      bodyText.includes('Contracts'),
    ];
    console.log(`  Checks: ${checks.filter(Boolean).length}/${checks.length} passed`);
    
    if (checks.every(Boolean)) {
      console.log('  PASS');
      passed++;
    } else {
      console.log('  FAIL - missing expected sections');
      failed++;
    }
  } catch (e) {
    console.log(`  FAIL: ${e.message.slice(0, 200)}`);
    failed++;
  }

  // Test 2: Navigation works
  console.log('\n=== TEST 2: Navigation ===');
  try {
    await page.goto(`${BASE_URL}/contracts`, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(3000);
    const h1 = await page.locator('h1').first().innerText();
    console.log(`  Contracts page H1: ${h1}`);
    console.log('  PASS');
    passed++;
  } catch (e) {
    console.log(`  FAIL: ${e.message.slice(0, 200)}`);
    failed++;
  }

  // Test 3: Ledger page
  console.log('\n=== TEST 3: Ledger page ===');
  try {
    await page.goto(`${BASE_URL}/ledger`, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(3000);
    const h1 = await page.locator('h1').first().innerText();
    console.log(`  Ledger page H1: ${h1}`);
    console.log('  PASS');
    passed++;
  } catch (e) {
    console.log(`  FAIL: ${e.message.slice(0, 200)}`);
    failed++;
  }

  // Test 4: Responsive mobile viewport
  console.log('\n=== TEST 4: Mobile viewport ===');
  try {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(2000);
    const bodyText = await page.innerText('body');
    if (bodyText.includes('Projects')) {
      console.log('  PASS - content visible on mobile');
      passed++;
    } else {
      console.log('  FAIL - no content on mobile');
      failed++;
    }
  } catch (e) {
    console.log(`  FAIL: ${e.message.slice(0, 200)}`);
    failed++;
  }

  // Take a full-page screenshot
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: SCREENSHOT, fullPage: true });
  console.log(`\nScreenshot saved to ${SCREENSHOT}`);

  // Summary
  console.log(`\n=== RESULTS ===`);
  console.log(`Passed: ${passed}/${passed + failed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Page errors: ${errors.length}`);
  
  await browser.close();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(console.error);
