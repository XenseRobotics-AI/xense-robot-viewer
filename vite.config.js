import { defineConfig } from 'vite';
import { readFileSync, watch } from 'fs';
import { simReadyPlugin } from './server/simready.js';

// npm uses unpadded numeric components. Git tags and the viewer use the calendar spelling.
const packageJson = JSON.parse(readFileSync('./package.json', 'utf-8'));
const version = packageJson.version.replace(
  /^(\d{4})\.(\d{1,2})\.(\d{1,2})-rc\.(\d+)$/,
  (_, year, month, day, rc) => `${year}.${month.padStart(2, '0')}.${day.padStart(2, '0')}.rc.${rc}`
);

function devWatchOptions() {
  // Let Chokidar honor an explicit user override.
  if (process.env.CHOKIDAR_USEPOLLING !== undefined) return {};

  try {
    const watcher = watch(new URL(import.meta.url));
    watcher.close();
    return {};
  } catch (error) {
    if (error.code !== 'EMFILE' && error.code !== 'ENOSPC') throw error;

    console.warn(`[vite] Native file watching is unavailable (${error.code}); using polling every 300 ms.`);
    return { usePolling: true, interval: 300 };
  }
}

// Vite plugin: replace version placeholder in HTML
function versionPlugin() {
  return {
    name: 'version-plugin',
    transformIndexHtml(html) {
      return html.replace(/Robot Viewer v\d+\.\d+\.\d+/g, `Robot Viewer v${version}`);
    }
  };
}

export default defineConfig(({ command }) => ({
  // Use relative paths, support file:// protocol and arbitrary deployment paths
  base: './',
  // Define global constants
  define: {
    '__APP_VERSION__': JSON.stringify(version)
  },
  plugins: [
    versionPlugin(),
    simReadyPlugin(),
    {
      name: 'viewer-third-party-notices',
      generateBundle() {
        for (const name of ['LICENSE', 'THIRD_PARTY_LICENSES']) {
          this.emitFile({ type: 'asset', fileName: 'licenses/huggingface-usd/' + name,
            source: readFileSync(new URL('./node_modules/@huggingface/usd-web-viewer/' + name, import.meta.url)) });
        }
        for (const name of ['license.occt-import-js.txt', 'license.occt.txt']) {
          this.emitFile({ type: 'asset', fileName: 'licenses/occt-import-js/' + name,
            source: readFileSync(new URL('./node_modules/occt-import-js/dist/' + name, import.meta.url)) });
        }
      }
    },
    // USD iframe headers plugin
    {
      name: 'configure-usd-iframe-headers',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          // Set COEP/COOP headers for all USD-related pages and resources
          if (req.url?.includes('usd-iframe.html') ||
              req.url?.includes('usd-viewer/') ||
              req.url?.includes('usd.html')) {
            res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
            res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
          }
          next();
        });
      }
    }
  ],
  server: {
    port: 3000,
    open: true,
    watch: command === 'serve' ? { ...devWatchOptions(), ignored: ['**/.cache/simready-*/**', '**/.venv-simready/**'] } : undefined,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.cache/simready-*/**', '**/.venv-simready/**'] },
    hmr: {
      overlay: false
    },
    // SharedArrayBuffer requires these headers (for USD WASM)
    headers: {
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Opener-Policy': 'same-origin',
    },
    // Use environment variable configuration, use default values if not set
    allowedHosts: process.env.VITE_ALLOWED_HOSTS?.split(',') || [
      'viewer.robotsfan.com',
      'localhost',
      '127.0.0.1'
    ]
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // Code splitting optimization
    rollupOptions: {
      output: {
        // Manual chunking strategy
        manualChunks: {
          // Bundle Three.js separately
          'three': ['three'],
          // Bundle CodeMirror related packages
          'codemirror': [
            'codemirror',
            '@codemirror/autocomplete',
            '@codemirror/commands',
            '@codemirror/lang-xml',
            '@codemirror/search',
            '@codemirror/state',
            '@codemirror/view'
          ],
          // Bundle CodeMirror themes
          'codemirror-themes': [
            '@uiw/codemirror-theme-dracula',
            '@uiw/codemirror-theme-github',
            '@uiw/codemirror-theme-vscode'
          ],
          // Bundle d3 separately
          'd3': ['d3']
        },
        // File naming rules
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          // wasm-bindgen's worker and the main module reference the same binary.
          if (assetInfo.name === 'usd_wasm_bg.wasm') return 'assets/[name]-[hash][extname]';
          const info = assetInfo.name.split('.');
          const ext = info[info.length - 1];
          if (/\.(mp4|webm|ogg|mp3|wav|flac|aac)(\?.*)?$/i.test(assetInfo.name)) {
            return `assets/media/[name]-[hash].[ext]`;
          }
          if (/\.(png|jpe?g|gif|svg|webp|avif)(\?.*)?$/i.test(assetInfo.name)) {
            return `assets/img/[name]-[hash].[ext]`;
          }
          if (/\.(woff2?|eot|ttf|otf)(\?.*)?$/i.test(assetInfo.name)) {
            return `assets/fonts/[name]-[hash].[ext]`;
          }
          return `assets/${ext}/[name]-[hash].[ext]`;
        }
      }
    },
    // Compression configuration
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true, // Remove console in production
        drop_debugger: true
      }
    },
    // Asset inline limit (assets smaller than 4kb are inlined as base64)
    assetsInlineLimit: 4096,
    // Enable CSS code splitting
    cssCodeSplit: true,
    // Generate source map (can be disabled in production to reduce size)
    sourcemap: false,
    // Enable gzip compressed size report
    reportCompressedSize: true,
    // Chunk size warning limit (500kb)
    chunkSizeWarningLimit: 1000
  },
  optimizeDeps: {
    exclude: ['urdf-loader', '@huggingface/usd-web-viewer'],
    force: true
  },
  esbuild: {
    target: 'es2020',
    charset: 'utf8'
  },
  clearScreen: false
}));

