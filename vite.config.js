import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'child_process'
import { writeFileSync } from 'fs'
import { dirname, resolve } from 'path'
import { fileURLToPath } from 'url'
import { getLatestChangelogVersion } from './src/data/updatesChangelog.js'

const __dirname = dirname(fileURLToPath(import.meta.url));

const commitSha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || (() => {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'latest';
  }
})();

const commitMsg = process.env.VERCEL_GIT_COMMIT_MESSAGE || (() => {
  try {
    return execSync('git log -1 --pretty=%s').toString().trim();
  } catch {
    return 'تحديث مباشر للمنظومة';
  }
})();

const buildTime = new Date().toISOString();
const appVersion = getLatestChangelogVersion();

/**
 * Updates public/version.json automatically on each production build
 * so the static version endpoint always matches the compiled bundle constants.
 */
function autoGenerateVersionJson() {
  return {
    name: 'auto-generate-version-json',
    apply: 'build',
    buildStart() {
      const payload = {
        version: appVersion,
        buildTime,
        updatedAt: buildTime,
        commitSha,
      };
      writeFileSync(
        resolve(__dirname, 'public/version.json'),
        JSON.stringify(payload, null, 2) + '\n',
        'utf8'
      );
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  base: '/',
  plugins: [react(), autoGenerateVersionJson()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD_TIME__: JSON.stringify(buildTime),
    __APP_COMMIT_SHA__: JSON.stringify(commitSha),
    __APP_COMMIT_MSG__: JSON.stringify(commitMsg),
  },
  server: {
    port: 3000,
    open: false
  }
})
