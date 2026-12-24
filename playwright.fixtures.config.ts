import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./fixtures',testMatch:'prepare.spec.ts',workers:1,retries:0,timeout:120000,reporter:'list',outputDir:'Test_Results/fixtures',use:{trace:'off',screenshot:'off',video:'off'}});
