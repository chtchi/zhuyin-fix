// Build web/index.html from web/template.html: inline extension/engine.js (exports stripped) and the icon,
// and copy the dictionary files next to it so the web version always matches the extension.
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const engine = read('extension/engine.js').replace(/^export /gm, '');
const icon = 'data:image/png;base64,' + fs.readFileSync(new URL('extension/icon128.png', root)).toString('base64');
const html = read('web/template.html').replace('/*ENGINE*/', () => engine).replace('%ICON%', icon);
fs.writeFileSync(new URL('web/index.html', root), html);
for (const f of ['dict.json', 'bigram.json']) fs.copyFileSync(new URL('extension/' + f, root), new URL('web/' + f, root));
console.log(`web/index.html ${(html.length / 1024).toFixed(0)}KB + dict.json + bigram.json`);
