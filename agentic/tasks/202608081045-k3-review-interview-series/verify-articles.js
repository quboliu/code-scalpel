'use strict';

const fs = require('fs');
const path = require('path');

const docsDir =
  '/home/muxunting/WorkSpace/Aranya/ResumeProj/00-代码手术刀/研究笔记/大厂后端面试-源码级深度剖析';
const repo =
  '/home/muxunting/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel';
const expected = [
  'README.md',
  '01-业务全景与总体架构.md',
  '02-HTTP请求链路-Gin-BFF与认证安全.md',
  '03-PostgreSQL数据模型-事务与索引.md',
  '04-异步任务系统与并发一致性.md',
  '05-多语言分析-IR与Neo4j知识图谱.md',
  '06-Redis缓存限流与热点治理.md',
  '07-Agent-Harness与LLM流式系统.md',
  '08-高并发高性能与容量演进.md',
  '09-高可用可观测部署与安全.md',
  '10-工程实践-测试体系与CI-CD.md',
  '11-面试作战手册.md',
  '附录A-源码地图与证据账本.md',
  '附录B-术语与原理速查.md',
];
const failures = [];
const actual = fs
  .readdirSync(docsDir)
  .filter((name) => name.endsWith('.md'))
  .sort();

if (JSON.stringify(actual) !== JSON.stringify([...expected].sort())) {
  failures.push('文件集合不符: ' + actual.join(', '));
}

let lines = 0;
let bytes = 0;
let links = 0;
let anchors = 0;
let directSourceAnchors = 0;
let symbolicSourceAnchors = 0;
let fences = 0;
let mermaidBlocks = 0;
const fenceMarker = String.fromCharCode(96).repeat(3);
const sourcePrefixes = ['backend/', 'frontend/'];

for (const name of expected) {
  const file = path.join(docsDir, name);
  const text = fs.readFileSync(file, 'utf8');
  const textLines = text.split('\n');
  lines += textLines.length - (text.endsWith('\n') ? 1 : 0);
  bytes += Buffer.byteLength(text);

  const fenceCount = textLines.filter((line) =>
    line.startsWith(fenceMarker),
  ).length;
  fences += fenceCount;
  mermaidBlocks += textLines.filter(
    (line) => line.trim() === fenceMarker + 'mermaid',
  ).length;
  if (fenceCount % 2) {
    failures.push(name + ': code fence 数为奇数 ' + fenceCount);
  }

  if (
    /\[\s*(TODO|TBD|FIXME|待补|待完善)\s*\]/i.test(text) ||
    /\b(TODO|TBD|FIXME)\b/i.test(text)
  ) {
    failures.push(name + ': 存在占位符');
  }
  if (/\\\[|\\\]/.test(text)) {
    failures.push(name + ': 存在 LaTeX block 分隔符');
  }
  if (
    /省下[^\n]{0,20}analy[sz]er|节省[^\n]{0,20}analy[sz]er/i.test(text)
  ) {
    failures.push(name + ': 仍有 Skip 节省 analyzer 的错误表述');
  }
  if (
    /sandbox[^\n]{0,24}默认[^\n]{0,16}15\s*(?:分钟|min)/i.test(text)
  ) {
    failures.push(name + ': 仍把 sandbox 代码默认值写成 15 分钟');
  }
  if (/Kimi|月之暗面/i.test(text)) {
    failures.push(name + ': 文章混入审稿过程标记');
  }

  const tick = String.fromCharCode(96);
  const inlineCode = new RegExp(
    tick + '([^' + tick + '\\n]+)' + tick,
    'g',
  );
  for (const codeMatch of text.matchAll(inlineCode)) {
    const sourcePath = /(?:backend|frontend)\/[A-Za-z0-9._/[\]{}*-]+/g;
    for (const pathMatch of codeMatch[1].matchAll(sourcePath)) {
      const relativePath = pathMatch[0];
      if (
        relativePath.includes('{') ||
        relativePath.includes('*') ||
        relativePath.includes('/...')
      ) {
        symbolicSourceAnchors += 1;
        continue;
      }
      directSourceAnchors += 1;
      if (!fs.existsSync(path.join(repo, relativePath))) {
        failures.push(name + ': 源码锚点不存在 ' + relativePath);
      }
    }
  }

  const markdownLink = /!?(?:\[[^\]]*\])\(([^)]+)\)/g;
  for (const match of text.matchAll(markdownLink)) {
    let target = match[1].trim();
    if (target.startsWith('<') && target.endsWith('>')) {
      target = target.slice(1, -1);
    }
    if (/^(?:https?:|mailto:|data:|#)/.test(target)) {
      continue;
    }
    target = target.split('#')[0].split('?')[0];
    if (!target) {
      continue;
    }
    let decoded;
    try {
      decoded = decodeURIComponent(target);
    } catch {
      decoded = target;
    }
    const resolved = path.resolve(path.dirname(file), decoded);
    links += 1;
    if (!fs.existsSync(resolved)) {
      failures.push(name + ': 断链 ' + match[1]);
    }
    const relRepo = path
      .relative(repo, resolved)
      .split(path.sep)
      .join('/');
    if (sourcePrefixes.some((prefix) => relRepo.startsWith(prefix))) {
      anchors += 1;
    }
  }
}

const readme = fs.readFileSync(path.join(docsDir, 'README.md'), 'utf8');
for (const name of expected.filter((item) => item !== 'README.md')) {
  if (!readme.includes(name)) {
    failures.push('README 未索引 ' + name);
  }
}

console.log(
  JSON.stringify(
    {
      files: actual.length,
      lines,
      bytes,
      localLinks: links,
      sourceAnchors: anchors,
      directSourceAnchors,
      symbolicSourceAnchors,
      fenceBoundaryLines: fences,
      mermaidBlocks,
      failures,
    },
    null,
    2,
  ),
);

if (failures.length) {
  process.exit(1);
}
