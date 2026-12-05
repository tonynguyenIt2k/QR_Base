import cascadeLayers from '@csstools/postcss-cascade-layers';
import tailwindcss from '@tailwindcss/vite';
import legacy from '@vitejs/plugin-legacy';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import {transform as lightningTransform} from 'lightningcss';
import path from 'path';
import postcss from 'postcss';
import {defineConfig, type Plugin} from 'vite';

const LEGACY_CSS_TARGETS = {
  chrome: 60 << 16,
  safari: 11 << 16,
  firefox: 60 << 16,
  edge: 79 << 16,
  ios_saf: 11 << 16,
};

/**
 * Downlevels Tailwind v4 CSS (@layer, oklch, @property fallback gates,
 * logical properties, CSS nesting, vendor prefixes) so old browsers
 * (Windows 7 Chrome 109, Chrome 60+, Safari 11–15, Firefox 60+, old WebViews)
 * render full colors, borders, shadows, and layouts cleanly.
 */
async function downlevelCssForLegacyBrowsers(
  css: string,
  filename: string,
  minify: boolean
): Promise<string> {
  const unwrapTwPropertyDefaults = {
    postcssPlugin: 'unwrap-tw-property-defaults',
    AtRule: {
      supports(atRule: postcss.AtRule) {
        if (
          atRule.params.includes('-webkit-hyphens') &&
          atRule.toString().includes('--tw-border-style')
        ) {
          atRule.replaceWith(atRule.nodes);
        }
      },
    },
  };

  const processed = await postcss([
    cascadeLayers(),
    unwrapTwPropertyDefaults,
  ]).process(css, {from: filename});

  const result = lightningTransform({
    filename,
    code: Buffer.from(processed.css, 'utf8'),
    minify,
    targets: LEGACY_CSS_TARGETS,
  });

  return Buffer.from(result.code).toString('utf8');
}

function legacyCssCompatPlugin(): Plugin {
  let isBuild = false;

  return {
    name: 'qrbatch-legacy-css-compat',
    enforce: 'post',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    async transform(code, id) {
      // In dev mode, downlevel CSS transformed by @tailwindcss/vite on the fly
      if (isBuild) return null;
      const cleanId = id.split('?')[0];
      if (!cleanId.endsWith('.css')) return null;
      if (!code.includes('@layer') && !code.includes('oklch') && !code.includes('--tw-')) {
        return null;
      }
      try {
        const downleveled = await downlevelCssForLegacyBrowsers(code, cleanId, false);
        return {code: downleveled, map: null};
      } catch {
        return null;
      }
    },
    async generateBundle(_options, bundle) {
      for (const [fileName, asset] of Object.entries(bundle)) {
        if (asset.type !== 'asset' || !fileName.endsWith('.css')) continue;
        const source =
          typeof asset.source === 'string'
            ? asset.source
            : Buffer.from(asset.source).toString('utf8');
        try {
          asset.source = await downlevelCssForLegacyBrowsers(source, fileName, true);
        } catch {
          // Keep original CSS if transformation fails
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      legacy({
        targets: [
          'chrome >= 60',
          'safari >= 11',
          'firefox >= 60',
          'edge >= 79',
          'ios >= 11',
          'android >= 6',
        ],
        modernTargets: 'chrome >= 64, safari >= 12, firefox >= 67, edge >= 79',
        modernPolyfills: true,
        renderLegacyChunks: true,
      }),
      legacyCssCompatPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      target: ['es2015', 'chrome64', 'safari12', 'firefox67', 'edge79'],
      cssTarget: ['chrome60', 'safari11', 'firefox60', 'edge79'],
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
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
