// node measure.mjs <font> <text>... (run from the repo root) → JSON widths from busy-lib's own font metrics.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const dir = process.cwd() + '/node_modules/@busy-app/busy-lib/dist/Utils/font/';
const { registerFontMaps, textWidth } = await import(pathToFileURL(dir + 'index.js').href);
const [font, ...texts] = process.argv.slice(2);
registerFontMaps(JSON.parse(readFileSync(dir + 'maps/' + font + '.json', 'utf8')));
console.log(JSON.stringify(Object.fromEntries(texts.map((t) => [t, textWidth(t, font)]))));
