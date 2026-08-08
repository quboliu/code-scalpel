import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const docsDir =
  '/home/muxunting/WorkSpace/Aranya/ResumeProj/00-代码手术刀/研究笔记/大厂后端面试-源码级深度剖析';
const frontend =
  '/home/muxunting/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel/frontend';
const require = createRequire(path.join(frontend, 'package.json'));
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>');

globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: dom.window.navigator,
});
globalThis.Element = dom.window.Element;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.SVGElement = dom.window.SVGElement;

const mermaidEntry = require.resolve('mermaid');
const { default: mermaid } = await import(pathToFileURL(mermaidEntry).href);
mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });

const marker = String.fromCharCode(96).repeat(3);
const failures = [];
let parsed = 0;

for (const name of fs
  .readdirSync(docsDir)
  .filter((item) => item.endsWith('.md'))
  .sort()) {
  const lines = fs.readFileSync(path.join(docsDir, name), 'utf8').split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].trim() !== marker + 'mermaid') {
      continue;
    }
    const startLine = index + 1;
    const body = [];
    index += 1;
    while (index < lines.length && lines[index].trim() !== marker) {
      body.push(lines[index]);
      index += 1;
    }
    try {
      await mermaid.parse(body.join('\n'));
      parsed += 1;
    } catch (error) {
      failures.push(
        name + ':' + startLine + ' ' + String(error?.message ?? error),
      );
    }
  }
}

console.log(JSON.stringify({ parsed, failures }, null, 2));
if (failures.length) {
  process.exit(1);
}
