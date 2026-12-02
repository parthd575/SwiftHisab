// Writes the server-rendered markup into dist/index.html so the page paints (and is indexed) before any script runs.
import { readdir, readFile, writeFile, rm } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const { render } = await import(new URL('.ssr/entry-server.js', root));
const file = new URL('dist/index.html', root);
const html = await readFile(file, 'utf8');
const body = await render();
// The first screen needs both Latin faces, so ask for them before the stylesheet is parsed.
const fonts = (await readdir(new URL('dist/assets', root))).filter((f) => /^(anek-latin-latin-standard|instrument-sans-latin-wght)-.*\.woff2$/.test(f));
const preload = fonts.map((f) => `<link rel="preload" href="/assets/${f}" as="font" type="font/woff2" crossorigin />`).join('');
await writeFile(file, html.replace('</head>', () => `${preload}</head>`).replace('<!--app-html-->', () => body));
await rm(new URL('.ssr', root), { recursive: true, force: true });
console.log(`prerendered ${(body.length / 1024).toFixed(0)} KB of markup`);
