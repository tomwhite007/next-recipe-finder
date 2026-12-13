import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:3001",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: [
    {
      command: "node e2e/mock-mealdb/server.mjs",
      url: "http://127.0.0.1:4010/api/json/v1/1/list.php?c=list",
      env: {
        MOCK_MEALDB_PORT: "4010",
      },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "npx next start -H 127.0.0.1 -p 3001",
      url: "http://127.0.0.1:3001/api/health",
      env: {
        MEALDB_API_BASE_URL: "http://127.0.0.1:4010/api/json/v1/1",
        NODE_ENV: "production",
      },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
