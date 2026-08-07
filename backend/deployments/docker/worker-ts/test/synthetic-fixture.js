const fs = require("fs");
const os = require("os");
const path = require("path");

function createTree(name, files) {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), `code-scalpel-${name}-`));
  const sourceRoot = path.join(tempRoot, name);
  for (const [relativePath, content] of Object.entries(files)) {
    const target = path.join(sourceRoot, relativePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, `${content}\n`);
  }
  return {
    sourceRoot,
    cleanup: () => fs.rmSync(tempRoot, { recursive: true, force: true }),
  };
}

function createCallsFixture() {
  return createTree("calls", {
    "index.ts": "function first() { second(); } function second() { return 1; } first();",
  });
}

function createMonorepoFixture() {
  return createTree("monorepo", {
    "index.ts": 'export const rootVersion = "1.0.0";',
    "packages/alpha/index.ts":
      "export const alpha = (value) => parseInt(String(value), 10) + 1;",
    "packages/beta/index.ts":
      "export const beta = (name) => { console.log(name); return name; };",
  });
}

module.exports = { createCallsFixture, createMonorepoFixture };
