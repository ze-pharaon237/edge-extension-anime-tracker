/**
 * Build de l'extension vers ./dist
 *   npm run build   → build de production
 *   npm run dev     → build + watch (recharger l'extension dans edge://extensions)
 *
 * Quatre sorties :
 *   - pages (popup + options) : HTML + JS (Preact) + CSS (Tailwind)
 *   - background.js           : service worker (ES module)
 *   - content.js              : content script (IIFE, injecté dans toutes les frames des sites supportés)
 *   - manifest.json           : généré depuis manifest.config.ts
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { build, type InlineConfig } from 'vite';
import { createManifest } from '../manifest.config';

const root = fileURLToPath(new URL('..', import.meta.url));
const srcDir = resolve(root, 'src');
const distDir = resolve(root, 'dist');
const watch = process.argv.includes('--watch');

const common = {
  configFile: false,
  logLevel: 'info',
} satisfies InlineConfig;

const sharedBuild = {
  outDir: distDir,
  emptyOutDir: false,
  target: 'es2022',
  sourcemap: watch,
  minify: !watch,
  ...(watch ? { watch: {} } : {}),
} satisfies InlineConfig['build'];

const pages: InlineConfig = {
  ...common,
  root: srcDir,
  base: './',
  publicDir: resolve(root, 'public'),
  plugins: [tailwindcss()],
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
  build: {
    ...sharedBuild,
    rollupOptions: {
      input: {
        popup: resolve(srcDir, 'popup/index.html'),
        options: resolve(srcDir, 'options/index.html'),
      },
    },
  },
};

const background: InlineConfig = {
  ...common,
  root,
  publicDir: false,
  build: {
    ...sharedBuild,
    lib: {
      entry: resolve(srcDir, 'background/index.ts'),
      formats: ['es'],
      fileName: () => 'background.js',
    },
  },
};

const content: InlineConfig = {
  ...common,
  root,
  publicDir: false,
  build: {
    ...sharedBuild,
    lib: {
      entry: resolve(srcDir, 'content/index.ts'),
      name: 'AnimeTrackerContent',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
  },
};

async function writeManifest(): Promise<void> {
  const pkg: unknown = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
  const version =
    typeof pkg === 'object' && pkg !== null && 'version' in pkg && typeof pkg.version === 'string'
      ? pkg.version
      : '0.0.0';
  const manifest = createManifest({ version });
  await writeFile(resolve(distDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}

async function main(): Promise<void> {
  await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });

  await build(pages);
  await build(background);
  await build(content);
  await writeManifest();

  console.log(
    watch
      ? '\n✔ Watch actif. Charge ./dist dans edge://extensions puis recharge l’extension après chaque build.'
      : '\n✔ Build terminé → ./dist (Charger l’extension non empaquetée dans edge://extensions).',
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
