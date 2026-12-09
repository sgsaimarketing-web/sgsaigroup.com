import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, Plugin } from 'vite';
import { getPublishedSitemapEntries } from './src/utils/seoRoutes.ts';

function seoAndAssetsPlugin(): Plugin {
  return {
    name: 'sgs-seo-and-assets',
    transformIndexHtml(html) {
      const token = (process.env.VITE_GOOGLE_SITE_VERIFICATION || '').trim();
      if (
        /^[a-zA-Z0-9_-]{8,128}$/.test(token) &&
        !/<meta\s+name=["']google-site-verification["']/i.test(html)
      ) {
        return html.replace(
          /<\/head>/i,
          `    <meta name="google-site-verification" content="${token}" />\n  </head>`
        );
      }
      return html;
    },
    closeBundle() {
      const rootDir = import.meta.dirname;
      const distDir = path.resolve(rootDir, 'dist');

      // 1. Automatically generate dist/sitemap.xml with the freshest build/content ISO date
      if (fs.existsSync(distDir)) {
        const distSitemapPath = path.resolve(distDir, 'sitemap.xml');
        const trackedSources = [
          path.resolve(rootDir, 'data', 'site-content.json'),
          path.resolve(rootDir, 'src', 'data', 'siteContent.ts'),
          path.resolve(rootDir, 'src', 'components', 'PrivacyNotice.tsx'),
          path.resolve(rootDir, 'src', 'utils', 'seoRoutes.ts'),
          path.resolve(rootDir, 'index.html'),
        ];
        let latestMs = 0;
        for (const candidate of trackedSources) {
          try {
            if (fs.existsSync(candidate)) {
              const stat = fs.statSync(candidate);
              if (stat.mtimeMs > latestMs) {
                latestMs = stat.mtimeMs;
              }
            }
          } catch {
            // ignore stat error
          }
        }
        const buildIsoDate = new Date(latestMs > 0 ? latestMs : Date.now()).toISOString().slice(0, 10);
        const urlNodes = getPublishedSitemapEntries()
          .map((entry) => {
            const loc = `https://sgsaigroup.com${entry.path === '/' ? '/' : entry.path}`;
            return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${buildIsoDate}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
          })
          .join('\n');
        const generatedSitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>\n`;
        fs.writeFileSync(distSitemapPath, generatedSitemap, 'utf8');
      }

      // 2. Never ship internal AI Studio prompt/diagnostic screenshots in production dist/
      const distAiStudioDir = path.resolve(distDir, 'assets', 'aistudio');
      if (fs.existsSync(distAiStudioDir)) {
        fs.rmSync(distAiStudioDir, { recursive: true, force: true });
      }

      // 3. Strip unreferenced local upload debug PNGs from production dist/
      const distUploadsDir = path.resolve(distDir, 'assets', 'uploads');
      if (fs.existsSync(distUploadsDir)) {
        const siteContentPath = path.resolve(rootDir, 'src', 'data', 'siteContent.ts');
        const dataJsonPath = path.resolve(rootDir, 'data', 'site-content.json');
        const combinedRefs =
          (fs.existsSync(siteContentPath) ? fs.readFileSync(siteContentPath, 'utf8') : '') +
          (fs.existsSync(dataJsonPath) ? fs.readFileSync(dataJsonPath, 'utf8') : '');

        for (const entry of fs.readdirSync(distUploadsDir)) {
          if (!combinedRefs.includes(`/assets/uploads/${entry}`)) {
            fs.rmSync(path.resolve(distUploadsDir, entry), { recursive: true, force: true });
          }
        }

        if (fs.readdirSync(distUploadsDir).length === 0) {
          fs.rmdirSync(distUploadsDir);
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), seoAndAssetsPlugin()],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/@supabase')) {
              return 'vendor-supabase';
            }
            if (id.includes('node_modules/lucide-react') || id.includes('node_modules/motion')) {
              return 'vendor-ui';
            }
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
