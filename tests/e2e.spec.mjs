/**
 * MechaSéance — Playwright End-to-End Browser Test Suite
 * Run locally after `npm install && npx playwright install chromium`:
 *   npx playwright test
 */

import { test, expect } from '@playwright/test';
import path from 'node:path';

const APP_URL = process.env.MECHASEANCE_URL || 'http://127.0.0.1:4173/';
const BASE_URL = APP_URL.replace(/\?.*$/, '');
const APP_URL_WITH_CACHE_BUST = `${BASE_URL}?v=${Date.now()}`;

test.describe('MechaSéance Core E2E (Desktop 1440x900)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('Sample load -> Break It -> Mechanism Autopsy -> Minimum Repair -> Piston -> Persistence', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(APP_URL_WITH_CACHE_BUST);
    await expect(page.locator('#statusLabel')).toContainText('SOLVED');

    // Break It -> verify real blockage + Autopsy card
    await page.click('#tabBtnExperiment');
    await page.click('#btnBreakIt');
    await expect(page.locator('#statusLabel')).toContainText('BLOCKED');

    // Switch back to Motion tab and apply mathematically derived minimum repair
    await page.click('#tabBtnMotion');
    await expect(page.locator('#autopsyBox')).toBeVisible();
    await page.click('#btnApplyMinRepair');
    await expect(page.locator('#statusLabel')).toContainText('SOLVED');

    // Predict-First 30s Challenge
    await page.click('#tabBtnExperiment');
    await page.click('#btnPredictJam');
    await expect(page.locator('#challengeResult')).toContainText('Correct!');

    // Switch to Slider-Crank Piston (button may be slow to respond)
    await page.click('#btnSamplePiston');
    await page.waitForSelector('#chartTitle', { timeout: 10000 });
    await page.waitForTimeout(1500); // allow full render cycle
    const chartTitle = await page.locator('#chartTitle').textContent();
    if (!chartTitle.includes('Piston Displacement')) {
      throw new Error(`Expected piston chart but got: ${chartTitle}`);
    }

    // Save & Reopen persistence
    await page.click('#btnSaveLocal');
    await page.click('#btnLoadLocal');
    await expect(page.locator('#statusLabel')).toContainText('SOLVED');

    // Keyboard stepping
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');

    expect(errors).toEqual([]);
  });

  test('Upload sample sketch, click 4 joints, and Bring to Life', async ({ page }) => {
    await page.goto(APP_URL_WITH_CACHE_BUST, { waitUntil: 'networkidle' });
    await page.waitForSelector('#traceBanner');
    const sampleImg = path.resolve('public/samples/sample_wiper.png');
    await page.setInputFiles('#sketchUploadInput', sampleImg);
    await expect(page.locator('#traceBanner')).toHaveClass(/open/);

    const box = await page.locator('#stageSvg').boundingBox();
    expect(box).not.toBeNull();
    // Click 4 distinct joints (O2, A, B, O4)
    await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.65);
    await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.45);
    await page.mouse.click(box.x + box.width * 0.65, box.y + box.height * 0.35);
    await page.mouse.click(box.x + box.width * 0.72, box.y + box.height * 0.65);

    await expect(page.locator('#btnBringToLife')).toBeEnabled({ timeout: 10000 });
    await page.click('#btnBringToLife');
    await expect(page.locator('#statusLabel')).toContainText('SOLVED', { timeout: 10000 });
  });
});

test.describe('MechaSéance Mobile & Reduced Motion (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

  test('Renders with zero horizontal overflow and respects prefers-reduced-motion', async ({ page }) => {
    await page.goto(APP_URL_WITH_CACHE_BUST);
    await expect(page.locator('#statusLabel')).toContainText('SOLVED');
    await expect(page.locator('#chkReducedMotion')).toBeChecked();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
  });
});
