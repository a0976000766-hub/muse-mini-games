import { defineConfig } from '@playwright/test';
// 可用 PLAYWRIGHT_CHROMIUM_PATH 指定系統 Chromium；未設定時用 Playwright
// 內建瀏覽器（npx playwright install chromium）。注意：本 VM 的
// /opt/meta-chromium 因 Hatch WebGL domain policy 無法 headless 啟動，勿指定它。
// CI（GitHub Actions，docs/e2e-workflow.yml）：runner 上 npx playwright
// install --with-deps chromium 後直接跑，webServer 自動啟動 preview。
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;
const isCI = !!process.env.CI;
export default defineConfig({
  testDir: './e2e',
  timeout: 90000,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 390, height: 844 },
    trace: 'retain-on-failure',
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    },
  },
  webServer: { command: 'npm run preview -- --port 4173', url: 'http://localhost:4173', reuseExistingServer: !isCI, timeout: 60000 }
});
