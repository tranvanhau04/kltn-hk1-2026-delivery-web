import { defineConfig } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

function findLocalChromium(): string | undefined {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) return undefined;
  const msPlaywrightDir = path.join(localAppData, 'ms-playwright');
  if (!fs.existsSync(msPlaywrightDir)) return undefined;
  const candidates = fs
    .readdirSync(msPlaywrightDir)
    .filter((d) => d.startsWith('chromium-'))
    .sort()
    .reverse();
  for (const dir of candidates) {
    const exe = path.join(msPlaywrightDir, dir, 'chrome-win64', 'chrome.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return undefined;
}

const localChromium = findLocalChromium();

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 12_000 },
  reporter: 'list',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
    headless: true,
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
    ...(localChromium ? { launchOptions: { executablePath: localChromium } } : {}),
  },
});
