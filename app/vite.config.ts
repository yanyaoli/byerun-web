import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

function normalizeVersion(raw?: string): string {
  return String(raw || '')
    .trim()
    .replace(/^v/i, '');
}

function getBeijingBuildTime(): string {
  const now = new Date();
  const beijing = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + 8 * 3600000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${beijing.getFullYear()}-${pad(beijing.getMonth() + 1)}-${pad(beijing.getDate())} ${pad(beijing.getHours())}:${pad(beijing.getMinutes())}:${pad(beijing.getSeconds())}`;
}

function resolveAppVersion(env: Record<string, string>): string {
  const explicit = normalizeVersion(env.VITE_APP_VERSION || process.env.VITE_APP_VERSION);
  if (explicit) return explicit;

  const ciRef = String(process.env.GITHUB_REF_NAME || '').trim();
  if (/^v\d+\.\d+/i.test(ciRef)) {
    return normalizeVersion(ciRef);
  }

  try {
    const tag = execSync('git describe --tags --match "v*" --abbrev=0', {
      stdio: ['ignore', 'pipe', 'ignore'],
      encoding: 'utf-8',
    }).trim();
    if (tag) return normalizeVersion(tag);
  } catch {
    // 若当前 HEAD 未直接可达 tag，再尝试读取最新语义化 v* tag
    try {
      const tags = execSync('git tag --list "v*" --sort=-v:refname', {
        stdio: ['ignore', 'pipe', 'ignore'],
        encoding: 'utf-8',
      })
        .split(/\r?\n/)
        .map((t) => t.trim())
        .filter(Boolean);
      if (tags[0]) return normalizeVersion(tags[0]);
    } catch {
      // 无 git 或浅克隆无 tag 时静默回退 package.json
    }
  }

  try {
    const pkgPath = fileURLToPath(new URL('./package.json', import.meta.url));
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    const pkgVer = normalizeVersion(pkg.version);
    if (pkgVer) return pkgVer;
  } catch {
    // ignore
  }

  return '1.0.0';
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());
  const appVersion = resolveAppVersion(env);
  const buildTime = getBeijingBuildTime();

  return {
    plugins: [tailwindcss(), vue()],
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __BUILD_TIME__: JSON.stringify(buildTime),
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: {
      target: 'es2020',
      cssMinify: 'lightningcss',
      cssCodeSplit: true,
      reportCompressedSize: false,
      rollupOptions: {
        output: {
          assetFileNames: (assetInfo) => {
            const name = assetInfo.name || '';
            const info = name.split('.');
            let extType = info[info.length - 1];

            if (/\.(mp4|webm|ogg|mp3|wav|flac|aac)(\?.*)?$/i.test(name)) {
              extType = 'media';
            } else if (/\.(png|jpe?g|gif|svg|ico|webp)(\?.*)?$/i.test(name)) {
              extType = 'img';
            } else if (/\.(woff2?|eot|ttf|otf)(\?.*)?$/i.test(name)) {
              extType = 'fonts';
            } else if (/\.css($|\?)/.test(name)) {
              extType = 'css';
            }
            return `assets/${extType}/[name]-[hash][extname]`;
          },
          entryFileNames: 'assets/js/[name]-[hash].js',
          chunkFileNames: 'assets/js/[name]-[hash].js',
          manualChunks(id: string) {
            if (id.includes('node_modules')) {
              if (id.includes('leaflet')) return 'vendor-map';
              if (id.includes('axios') || id.includes('socket.io')) return 'vendor-network';
              if (id.includes('vue') || id.includes('pinia') || id.includes('vue-router'))
                return 'vendor-framework';
              return 'vendor';
            }
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: false,
      allowedHosts: true,
      cors: true,
      proxy: {
        '/devproxy': {
          target: 'https://run-lb.tanmasports.com/v1',
          secure: false,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/devproxy/, ''),
        },
      },
    },
  };
});
