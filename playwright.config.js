import { defineConfig } from '@playwright/test';
// 可用 PLAYWRIGHT_CHROMIUM_PATH 指定系統 Chromium；未設定時用 Playwright
// 內建瀏覽器（npx playwright install chromium）。注意：本 VM 的
// /opt/meta-chromium 因 Hatch WebGL domain policy 無法 headless 啟動，勿指定它。
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;
export default defineConfig({
  testDir: './e2e',
  timeout: 90000,
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 390, height: 844 },
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    },
  },
  webServer: { command: 'npm run preview -- --port 4173', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 60000 }
});
