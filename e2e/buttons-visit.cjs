/**
 * The R48 checks that follow buttons as a visitor (e2e/builder-07-buttons.cjs): in Preview and in a downloaded file,
 * each button lands where it was told.
 */
const { mkdtempSync, readFileSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { expect } = require('./editor-server.cjs');

const GIFT = 'https://example.com/gift';
const frameOf = (page) => page.frameLocator('[data-testid=preview-frame]');

/** "Why it tastes better" is at the top of the window, or as near as the end of the page allows. */
function AT_WHY() {
  const el = document.querySelector('[data-block="home-why"]');
  if (!el) return false;
  const top = el.getBoundingClientRect().top;
  const end = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  return window.scrollY > 0 && top > -2 && (top < 120 || (end && top < window.innerHeight));
}

async function openPreview(page, title) {
  await page.getByTestId('preview').click();
  await frameOf(page).locator('#page .lp-box').first().waitFor({ timeout: 60_000 });
  await shown(page, title);
}

async function shown(page, title) {
  await page.waitForFunction((t) => document.querySelector('[data-testid=preview-page]')?.textContent === t, title, { timeout: 10_000 })
    .catch(async () => { throw new Error(`expected "${title}", the bar says "${await page.getByTestId('preview-page').innerText()}"`); });
}

const heroButton = (frame, i) => frame.locator('[data-block=home-hero] .lc-button').nth(i);

async function stepPreview(page, context, openPage) {
  await openPage(page, 'Home');
  await openPreview(page, 'Home');
  const frame = frameOf(page);
  await heroButton(frame, 0).click();
  await shown(page, 'Coffee club');
  await page.getByTestId('preview-back').click();
  await shown(page, 'Home');
  await heroButton(frame, 1).click();
  const inner = await (await page.getByTestId('preview-frame').elementHandle())?.contentFrame();
  await inner?.waitForFunction(AT_WHY, null, { timeout: 5_000 })
    .catch(() => { throw new Error('the section button did not scroll to "Why it tastes better"'); });
  const mail = await heroButton(frame, 2).getAttribute('href');
  expect(mail === 'mailto:hello@fernwood.example', `email href: ${mail}`);
  await frame.locator('[data-block=site-top] a', { hasText: /^Coffee club$/ }).first().click().catch(async () => {
    await heroButton(frame, 0).click();
  });
  await shown(page, 'Coffee club');
  const club = (i) => frame.locator('[data-block=club-join] .lc-button').nth(i);
  expect((await club(0).getAttribute('href')) === 'tel:+15550100', `phone href: ${await club(0).getAttribute('href')}`);
  expect((await club(1).getAttribute('target')) === '_blank', 'the web address does not open a new tab');
  const [tab] = await Promise.all([context.waitForEvent('page'), club(1).click()]);
  await tab.waitForLoadState();
  expect(tab.url() === GIFT, `new tab: ${tab.url()}`);
  await tab.close();
  await club(2).click();
  const bag = frame.locator('.lp-bag');
  await bag.waitFor();
  expect(/\(1\)/.test(await bag.innerText()), `bag: ${await bag.innerText()}`);
  await page.keyboard.press('Escape');
  await page.getByTestId('preview-overlay').waitFor({ state: 'detached' }).catch(async () => {
    await page.getByTestId('exit-preview').click();
    await page.getByTestId('preview-overlay').waitFor({ state: 'detached' });
  });
  return 'Preview: page, section scroll, mailto:, tel:, new tab at the https address, cart (1)';
}

async function download(page, dir) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  const path = join(dir, file.suggestedFilename());
  writeFileSync(path, readFileSync(await file.path()));
  return path;
}

async function stepDownload(page, context, openPage) {
  const dir = mkdtempSync(join(tmpdir(), 'r48-'));
  await openPage(page, 'Home');
  const home = await download(page, dir);
  await openPage(page, 'Coffee club');
  const club = await download(page, dir);
  const tab = await context.newPage();
  await tab.goto(`file://${home}`);
  await tab.locator('[data-block=home-hero] .lc-button').first().waitFor();
  const hero = (i) => tab.locator('[data-block=home-hero] .lc-button').nth(i);
  expect((await hero(2).getAttribute('href')) === 'mailto:hello@fernwood.example', 'download: email href');
  await hero(1).click();
  await tab.waitForFunction(AT_WHY, null, { timeout: 5_000 });
  await hero(0).click();
  await tab.waitForURL(/coffee-club\.html$/);
  await tab.goto(`file://${club}`);
  const join_ = (i) => tab.locator('[data-block=club-join] .lc-button').nth(i);
  await join_(0).waitFor();
  expect((await join_(0).getAttribute('href')) === 'tel:+15550100', 'download: tel href');
  const [popup] = await Promise.all([context.waitForEvent('page'), join_(1).click()]);
  await popup.waitForLoadState();
  expect(popup.url() === GIFT, `download new tab: ${popup.url()}`);
  await popup.close();
  await join_(2).click();
  await tab.locator('.lp-bag').waitFor();
  expect(/\(1\)/.test(await tab.locator('.lp-bag').innerText()), 'download: the bag did not count 1');
  await tab.close();
  return 'Download: section scroll, coffee-club.html, mailto:, tel:, new tab, cart (1)';
}

module.exports = { GIFT, stepPreview, stepDownload };
