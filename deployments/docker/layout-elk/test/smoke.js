// ELK 布局 CLI 冒烟测试（设计 R1）：构造小图 fixture → 跑 CLI → 断言
//   1. 文件卡片两两不重叠（节点零重叠契约）；
//   2. 每条边折线严格正交（相邻点共 x 或共 y）；
//   3. 每个文件卡片落在其社区容器 bounds 内（compound 包含子节点）。
// fail-closed：任一断言失败即抛错非零退出。
const { execFileSync } = require("child_process");
const path = require("path");
const protobuf = require("protobufjs");

const workerRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(workerRoot, "../../..");
const protoPath = path.join(repoRoot, "proto/maplayout/v1/layout.proto");
const dist = path.join(workerRoot, "dist/index.js");

const root = new protobuf.Root();
const protobufRoot = path.dirname(require.resolve("protobufjs/package.json"));
root.resolvePath = (origin, target) => {
  if (target.startsWith("google/protobuf/")) {
    return path.join(protobufRoot, target);
  }
  return path.resolve(path.dirname(origin), target);
};
root.loadSync(protoPath, { keepCase: false }).resolveAll();

const LayoutRequest = root.lookupType("codescalpel.maplayout.v1.LayoutRequest");
const LayoutResponse = root.lookupType("codescalpel.maplayout.v1.LayoutResponse");

// 两个社区，各 3-4 个文件，社区内边 + 社区间边。
function mkFiles(prefix, n) {
  const files = [];
  for (let i = 0; i < n; i += 1) {
    files.push({ id: `${prefix}/f${i}`, width: 220, height: 96 });
  }
  return files;
}
const request = {
  communities: [
    {
      id: "c0000",
      nodeCount: 4,
      files: mkFiles("c0", 4),
      intraEdges: [
        { sourceId: "c0/f0", targetId: "c0/f1", semanticClass: "call", weight: 3 },
        { sourceId: "c0/f1", targetId: "c0/f2", semanticClass: "structure", weight: 1 },
        { sourceId: "c0/f0", targetId: "c0/f3", semanticClass: "type", weight: 2 },
      ],
    },
    {
      id: "c0001",
      nodeCount: 3,
      files: mkFiles("c1", 3),
      intraEdges: [{ sourceId: "c1/f0", targetId: "c1/f1", semanticClass: "call", weight: 1 }],
    },
  ],
  interEdges: [{ sourceId: "c0000", targetId: "c0001", semanticClass: "call", weight: 5 }],
  params: { nodeSpacing: 60, layerSpacing: 80, communityPadding: 48, communityGap: 160, cornerRadius: 12 },
};

const reqMsg = LayoutRequest.fromObject(request);
const reqBytes = LayoutRequest.encode(reqMsg).finish();

const out = execFileSync(process.execPath, [dist, "--emit", "proto"], {
  input: reqBytes,
  env: { ...process.env, LAYOUT_ELK_PROTO: protoPath },
  maxBuffer: 64 * 1024 * 1024,
});

const res = LayoutResponse.toObject(LayoutResponse.decode(out), { longs: Number, defaults: true, arrays: true });
const containers = res.containers || [];
const nodes = res.nodes || [];
const edges = res.edges || [];

function fail(msg) {
  throw new Error(`ELK smoke failed: ${msg}`);
}

if (containers.length !== 2) fail(`expected 2 containers, got ${containers.length}`);
if (nodes.length !== 7) fail(`expected 7 file nodes, got ${nodes.length}`);
if (edges.length < 4) fail(`expected >=4 routed edges, got ${edges.length}`);

// 1. 节点零重叠（同图所有文件卡片两两不重叠，正面积相交才算重叠）。
for (let i = 0; i < nodes.length; i += 1) {
  for (let j = i + 1; j < nodes.length; j += 1) {
    const a = nodes[i];
    const b = nodes[j];
    const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    if (overlap) fail(`nodes overlap: ${a.id} ${JSON.stringify(a)} vs ${b.id} ${JSON.stringify(b)}`);
  }
}

// 2. 边正交：相邻点共 x 或共 y（容差 1e-3）。
const TOL = 1e-3;
for (const e of edges) {
  const pts = e.points || [];
  if (pts.length < 4) fail(`edge ${e.sourceId}->${e.targetId} has <2 points`);
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const dx = Math.abs(pts[i] - pts[i + 2]);
    const dy = Math.abs(pts[i + 1] - pts[i + 3]);
    if (dx > TOL && dy > TOL) {
      fail(`edge ${e.sourceId}->${e.targetId} segment ${i / 2} non-orthogonal (${dx},${dy})`);
    }
  }
}

// 3. compound 包含：每个文件卡片落在其社区容器内。
const contById = new Map(containers.map((c) => [c.id, c]));
for (const n of nodes) {
  const c = contById.get(n.communityId);
  if (!c) fail(`node ${n.id} community ${n.communityId} has no container`);
  if (n.x < c.x - TOL || n.y < c.y - TOL || n.x + n.w > c.x + c.w + TOL || n.y + n.h > c.y + c.h + TOL) {
    fail(`node ${n.id} ${JSON.stringify(n)} escapes container ${JSON.stringify(c)}`);
  }
}

// 4. 社区间边带 community_a/b 且 cross_community=true。
const cross = edges.filter((e) => e.crossCommunity);
if (cross.length < 1) fail("expected at least 1 cross-community edge");
for (const e of cross) {
  if (!e.communityA || !e.communityB) fail(`cross edge missing community pair: ${JSON.stringify(e)}`);
  if (e.communityA > e.communityB) fail(`community pair not lexicographic: ${e.communityA} ${e.communityB}`);
}

// 5. 确定性：再跑一次，字节级一致。
const out2 = execFileSync(process.execPath, [dist, "--emit", "proto"], {
  input: reqBytes,
  env: { ...process.env, LAYOUT_ELK_PROTO: protoPath },
  maxBuffer: 64 * 1024 * 1024,
});
if (Buffer.compare(out, out2) !== 0) fail("non-deterministic output across two runs");

console.log(`ELK smoke OK: ${containers.length} containers, ${nodes.length} nodes, ${edges.length} edges (${cross.length} cross-community), deterministic`);
