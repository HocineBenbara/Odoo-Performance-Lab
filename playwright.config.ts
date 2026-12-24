import { defineConfig } from '@playwright/test';

export default defineConfig({

  // Dossier des tests / Test directory
  testDir: './tests/playwright',
  testMatch: ['**/erp-12.spec.ts','**/erp-extra.spec.ts'],

  // Configuration d'exécution / Execution settings
  workers: 1,
  retries: 0,
  timeout: 120000,

  // Rapports / Reports
  reporter: [
    ['list'],
    [
      'html',
      {
        outputFolder:
          process.env.PW_REPORT_DIR ||
          'Test_Results/playwright/html',
        open: 'never'
      }
    ],
    [
      'json',
      {
        outputFile:
          process.env.PW_JSON ||
          'Test_Results/playwright/results.json'
      }
    ]
  ],

  // Dossier des preuves / Test artifacts directory
  outputDir:
    process.env.PW_ARTIFACTS ||
    'Test_Results/playwright/artifacts',

  // Configuration du navigateur / Browser settings
  use: {
    browserName: 'chromium',

    // Afficher le navigateur / Display browser
    headless: false,

    // Enregistrer les vidéos / Record videos
    video: 'on',

    // Capturer les échecs / Capture failures
    screenshot: 'only-on-failure',

    // Conserver les traces en cas d'échec
    // Retain traces on failure
    trace: 'retain-on-failure'
  }
});
