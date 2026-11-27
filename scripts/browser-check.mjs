import { chromium } from 'playwright-core';

const BASE_URL = process.env.GITHUBTREND_URL || process.env.REPOTIDE_URL || process.env.STARSCOPE_URL || 'http://127.0.0.1:3100';

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
page.on('pageerror', (error) => errors.push(error.message));

await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForSelector('.repo-card:not(.skeleton)', { timeout: 30000 });
const title = await page.locator('h1').first().innerText();
const cards = await page.locator('.repo-card:not(.skeleton)').count();
const firstRepo = await page.locator('.repo-heading strong').first().innerText();
const gains = await page.locator('.repo-meta .gain').count();
await page.screenshot({ path: '/tmp/githubtrend-home.png', fullPage: true });

await page.getByRole('button', { name: '本周' }).click();
await page.waitForTimeout(1800);
const weeklyCards = await page.locator('.repo-card:not(.skeleton)').count();
const weeklyFirst = await page.locator('.repo-heading strong').first().innerText();
await page.locator('.search-box input').fill('python');
const searchedCards = await page.locator('.repo-card:not(.skeleton)').count();
await page.locator('.search-box input').fill('');

const bookmark = page.locator('.repo-card .bookmark').first();
const wasFavorite = (await bookmark.getAttribute('class') || '').includes('active');
if (!wasFavorite) await bookmark.click();
await page.waitForTimeout(800);
await page.getByRole('button', { name: /我的收藏/ }).click();
await page.waitForTimeout(800);
const favoritesCards = await page.locator('.repo-card:not(.skeleton)').count();
const favoriteFirst = await page.locator('.repo-heading strong').first().innerText();

await page.getByRole('button', { name: /配置 AI/ }).first().click();
await page.waitForSelector('.modal');
const modalVisible = await page.locator('.modal').isVisible();
await page.screenshot({ path: '/tmp/githubtrend-settings.png' });
await page.locator('.modal .icon-button').click();

await page.goto(`${BASE_URL}/repo/obra/superpowers`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForSelector('.markdown-body', { timeout: 30000 });
const readerTitle = await page.locator('.repo-title h1').innerText();
const readmeHeadings = await page.locator('.markdown-body h1, .markdown-body h2').count();
await page.getByRole('button', { name: '中文译文' }).click();
const configPromptVisible = await page.getByRole('button', { name: '配置 AI' }).last().isVisible();
await page.screenshot({ path: '/tmp/githubtrend-reader.png', fullPage: true });

console.log(JSON.stringify({
  title, cards, firstRepo, gains, weeklyCards, weeklyFirst, searchedCards,
  favoritesCards, favoriteFirst, modalVisible, readerTitle, readmeHeadings,
  configPromptVisible, errors,
}, null, 2));
await browser.close();
