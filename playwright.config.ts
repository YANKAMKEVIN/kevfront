import { defineConfig, devices } from '@playwright/test';

// Port configurable pour ne pas entrer en collision avec un autre serveur local.
// Jamais de réutilisation d'un serveur existant : sur une machine partagée, un
// autre projet peut occuper le port (freshStart vérifie aussi le titre de la page).
const port = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // Captures de référence rangées par profil, sans suffixe de plateforme (CI Linux).
  snapshotPathTemplate: '{testDir}/captures/{projectName}/{arg}{ext}',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'off',
    screenshot: 'only-on-failure',
    // Rendu des polices identique d'une machine à l'autre (captures de référence).
    launchOptions: { args: ['--font-render-hinting=none'] },
  },
  webServer: { command: `npx vite preview --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: false, timeout: 60_000 },
  projects: [
    { name: 'bureau', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
