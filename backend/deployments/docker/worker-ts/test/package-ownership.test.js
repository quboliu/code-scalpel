// 包归属契约测试：对真实 worker 跑一个合成 monorepo fixture，断言
//   1) 按目录派多 package（packages/alpha、packages/beta、根包），不再塌缩成单一 package；
//   2) 编译器自身 lib.*.d.ts / 任何 node_modules 文件不进项目文件集（无对应 FILE 节点）；
//   3) 每个文件挂到与其目录匹配的 package（PACKAGE→FILE CONTAINS）。
// 复现的是 zod 线上 bug：345 文件归一个 package、路径解析到 .../node_modules/typescript/lib。
const { execFileSync } = require("child_process");
const path = require("path");
const protobuf = require("protobufjs");
const { createMonorepoFixture } = require("./synthetic-fixture");

const workerRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(workerRoot, "../../..");
const protoPath = path.join(repoRoot, "proto/ir/v1/analysis.proto");
const dist = path.join(workerRoot, "dist/index.js");
const fixture = createMonorepoFixture();

process.on("exit", fixture.cleanup);

const root = new protobuf.Root();
const protobufRoot = path.dirname(require.resolve("protobufjs/package.json"));
root.resolvePath = (origin, target) => {
  if (target.startsWith("google/protobuf/")) {
    return path.join(protobufRoot, target);
  }
  return path.resolve(path.dirname(origin), target);
};
root.loadSync(protoPath, { keepCase: false }).resolveAll();

const bytes = execFileSync(process.execPath, [dist, "--source", fixture.sourceRoot, "--emit", "proto"], {
  env: { ...process.env, TS_WORKER_PROTO: protoPath },
});

const AnalysisResult = root.lookupType("codescalpel.ir.v1.AnalysisResult");
const decoded = AnalysisResult.toObject(AnalysisResult.decode(bytes), { enums: String, longs: Number });
const nodes = decoded.nodes || [];
const edges = decoded.edges || [];

function fail(msg) {
  throw new Error(`package-ownership: ${msg}`);
}

const packages = nodes.filter((n) => n.type === "NODE_TYPE_PACKAGE");
const fileNodes = nodes.filter((n) => n.type === "NODE_TYPE_FILE");

// 1) 多 package：alpha / beta / 根包，至少 3 个。
const pkgQNames = new Set(packages.map((p) => p.qualifiedName));
if (packages.length < 3) {
  fail(`expected >=3 package nodes (per-directory), got ${packages.length}: ${[...pkgQNames].join(", ")}`);
}
for (const want of ["packages/alpha", "packages/beta"]) {
  if (!pkgQNames.has(want)) {
    fail(`missing package node for directory ${want}; got ${[...pkgQNames].join(", ")}`);
  }
}
// 根包：qualifiedName = 源根 basename "monorepo"
if (!pkgQNames.has("monorepo")) {
  fail(`missing root package node "monorepo"; got ${[...pkgQNames].join(", ")}`);
}

// 2) 没有任何 package / 文件路径落在 node_modules / typescript lib。
const looksExternal = (s) =>
  typeof s === "string" && (s.includes("node_modules") || s.includes("typescript/lib"));
for (const p of packages) {
  if (looksExternal(p.qualifiedName) || looksExternal(p.name)) {
    fail(`package node leaked into external dep: ${p.qualifiedName}`);
  }
}
for (const f of fileNodes) {
  const fp = (f.location && f.location.filePath) || f.qualifiedName || "";
  if (looksExternal(fp)) {
    fail(`file node leaked from external dep / compiler lib: ${fp}`);
  }
}

// 3) 每个文件挂到与其目录匹配的 package（PACKAGE→FILE CONTAINS）。
const nodeById = new Map(nodes.map((n) => [n.id, n]));
const containsByTarget = new Map();
for (const e of edges) {
  if (e.type === "EDGE_TYPE_CONTAINS") {
    const src = nodeById.get(e.sourceId);
    if (src && src.type === "NODE_TYPE_PACKAGE") {
      containsByTarget.set(e.targetId, src);
    }
  }
}
const expectations = {
  "packages/alpha/index.ts": "packages/alpha",
  "packages/beta/index.ts": "packages/beta",
  "index.ts": "monorepo",
};
for (const f of fileNodes) {
  const rel = f.qualifiedName;
  const wantPkg = expectations[rel];
  if (!wantPkg) {
    fail(`unexpected project file node: ${rel}`);
  }
  const owner = containsByTarget.get(f.id);
  if (!owner) {
    fail(`file ${rel} has no containing package`);
  }
  if (owner.qualifiedName !== wantPkg) {
    fail(`file ${rel} contained by package ${owner.qualifiedName}, want ${wantPkg}`);
  }
}
if (fileNodes.length !== 3) {
  fail(`expected exactly 3 project file nodes, got ${fileNodes.length}: ${fileNodes.map((f) => f.qualifiedName).join(", ")}`);
}

console.log(
  `package-ownership OK: packages=${packages.length} files=${fileNodes.length} pkgs=[${[...pkgQNames].join(", ")}]`,
);
