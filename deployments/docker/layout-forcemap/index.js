// Node 力导向地图布局 CLI（ADR 0023 修订三 / M1）。
//
// 协议：stdin 收 JSON 请求 { nodes:[{id,community}], edges:[{source,target,weight}],
// params:{seed,iterations,cardW,cardH,padding,communityGap} }；stdout 吐 JSON 结果
// { nodes:[{id,community,x,y}], communities:[{id,w,h,cx,cy}] }。
// 对齐本仓 polyglot worker 既定模式（Node CLI 子进程 + Go shell 调），协议用 JSON 免 protoc。
//
// 算法（业界「图变地图」标准 = 力导向 + 社区聚类；聚类在 Go 侧 Louvain 已做，本 CLI 只跑
// ngraph.forcelayout）：
//   1. 微观：对每个社区的诱导子图跑力导向 → 文件局部坐标，缩放到卡片密度、归一化使卡片
//      落在 [0,W]x[0,H]，算出社区局部 bbox(W,H)。
//   2. 宏观：把每个社区当超节点、社区间边权求和建社区图（无耦合社区挂到最大社区避免被
//      斥力甩飞），跑力导向 → 社区中心（耦合紧的社区相邻）。社区去重叠打包在 Go 侧
//      （layout/pack.go）。
//
// 确定性：mulberry32(seed) 播种 + 全程 Math.random 钉死成该 PRNG + 输入按 id 排序 + 固定
// 迭代数 + 显式设初始坐标（非随机初始化）-> 给定输入产出稳定。
"use strict";

const fs = require("fs");
const createGraph = require("ngraph.graph");
const createLayout = require("ngraph.forcelayout");

// mulberry32：32 位确定性 PRNG（seed 固定 -> 序列固定）。
function mulberry32(seed) {
  let a = seed >>> 0;
  if (a === 0) a = 0x9e3779b9;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function readStdin() {
  try {
    return fs.readFileSync(0, "utf8");
  } catch (e) {
    return fs.readFileSync("/dev/stdin", "utf8");
  }
}

// runForce 对给定节点 id 列表 + 边（[a,b]）跑确定性力导向，返回 id -> {x,y}。
// rng 用于确定性初始坐标（黄金角螺旋 + 播种微扰），避免 ngraph 随机初始化破坏确定性。
// settings 覆盖物理参数（微观紧凑 / 宏观铺开）。
function runForce(nodeIds, links, iterations, rng, settings) {
  const g = createGraph();
  for (const id of nodeIds) g.addNode(id);
  for (const link of links) {
    const a = link[0];
    const b = link[1];
    if (g.hasNode(a) && g.hasNode(b) && a !== b) g.addLink(a, b);
  }
  const layout = createLayout(
    g,
    Object.assign(
      {
        timeStep: 0.5,
        dimensions: 2,
        gravity: -12,
        theta: 0.8,
        springLength: 30,
        springCoefficient: 0.8,
        dragCoefficient: 0.9,
      },
      settings || {}
    )
  );
  // 显式确定性初始坐标（黄金角螺旋 + 播种微扰），保证唯一且无重合。
  const n = nodeIds.length;
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const r = 30 * Math.sqrt(i + 1);
    const ang = i * golden;
    const jx = (rng() - 0.5) * 2;
    const jy = (rng() - 0.5) * 2;
    layout.setNodePosition(nodeIds[i], Math.cos(ang) * r + jx, Math.sin(ang) * r + jy);
  }
  const iters = iterations > 0 ? iterations : 400;
  for (let i = 0; i < iters; i++) layout.step();
  const out = {};
  for (const id of nodeIds) {
    const p = layout.getNodePosition(id);
    out[id] = { x: p.x, y: p.y };
  }
  return out;
}

function bbox(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  if (!isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}

// medianNearest：所有点到其最近邻距离的中位数（对离群点稳健的尺度估计）。
function medianNearest(points) {
  const n = points.length;
  if (n < 2) return 0;
  const nn = [];
  for (let i = 0; i < n; i++) {
    let best = Infinity;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const dx = points[i].x - points[j].x;
      const dy = points[i].y - points[j].y;
      const d = Math.hypot(dx, dy);
      if (d < best) best = d;
    }
    if (isFinite(best)) nn.push(best);
  }
  if (nn.length === 0) return 0;
  nn.sort((a, b) => a - b);
  return nn[Math.floor(nn.length / 2)];
}

function main() {
  const raw = readStdin();
  const req = JSON.parse(raw);
  const params = req.params || {};
  const seed = (params.seed | 0) || 1;
  const iterations = params.iterations | 0;
  const cardW = params.cardW > 0 ? params.cardW : 220;
  const cardH = params.cardH > 0 ? params.cardH : 96;
  const pad = params.padding > 0 ? params.padding : 64;
  const communityGap = params.communityGap > 0 ? params.communityGap : 240;

  // 全程 Math.random 钉死成播种 PRNG（防 ngraph 内部任何随机破坏确定性）。
  const rng = mulberry32(seed);
  Math.random = rng;

  const nodes = (req.nodes || []).slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const edges = (req.edges || []).slice().sort((a, b) => {
    if (a.source !== b.source) return a.source < b.source ? -1 : 1;
    return a.target < b.target ? -1 : a.target > b.target ? 1 : 0;
  });

  // 按社区分组（确定性顺序）。
  const commOf = {};
  const byComm = new Map();
  const commOrder = [];
  for (const nd of nodes) {
    const c = nd.community || "c0000";
    commOf[nd.id] = c;
    if (!byComm.has(c)) {
      byComm.set(c, []);
      commOrder.push(c);
    }
    byComm.get(c).push(nd.id);
  }
  commOrder.sort();

  // 社区内 / 社区间边。社区间键用 "|" 分隔（社区 id 为 cXXXX，无 "|"）。
  const intraLinks = new Map();
  const interWeight = new Map();
  for (const c of commOrder) intraLinks.set(c, []);
  for (const e of edges) {
    const ca = commOf[e.source];
    const cb = commOf[e.target];
    if (ca === undefined || cb === undefined) continue;
    if (ca === cb) {
      intraLinks.get(ca).push([e.source, e.target]);
    } else {
      const a = ca < cb ? ca : cb;
      const b = ca < cb ? cb : ca;
      const key = a + "|" + b;
      interWeight.set(key, (interWeight.get(key) || 0) + (e.weight > 0 ? e.weight : 1));
    }
  }

  // 微观：每社区局部坐标 + bbox。
  const outNodes = [];
  const commBox = new Map();
  for (const c of commOrder) {
    const ids = byComm.get(c);
    const pos = runForce(ids, intraLinks.get(c), iterations, rng);
    const pts = ids.map((id) => pos[id]);
    const box = bbox(pts);
    const spanX = box.maxX - box.minX;
    const spanY = box.maxY - box.minY;
    // 缩放到卡片密度：每节点占地 ~ pitch^2。
    const pitch = Math.hypot(cardW, cardH) * 1.4;
    const targetSide = Math.sqrt(ids.length) * pitch;
    const span = Math.max(spanX, spanY, 1e-9);
    const scale = ids.length > 1 ? targetSide / span : 1;
    const offX = cardW / 2 + pad;
    const offY = cardH / 2 + pad;
    for (const id of ids) {
      const p = pos[id];
      outNodes.push({
        id,
        community: c,
        x: (p.x - box.minX) * scale + offX,
        y: (p.y - box.minY) * scale + offY,
      });
    }
    const w = spanX * scale + cardW + 2 * pad;
    const h = spanY * scale + cardH + 2 * pad;
    commBox.set(c, { w, h });
  }

  // 宏观：社区中心（社区图力导向）。
  const commLinks = [];
  const commDegree = new Map();
  for (const c of commOrder) commDegree.set(c, 0);
  for (const key of Array.from(interWeight.keys()).sort()) {
    const parts = key.split("|");
    commLinks.push([parts[0], parts[1]]);
    commDegree.set(parts[0], commDegree.get(parts[0]) + 1);
    commDegree.set(parts[1], commDegree.get(parts[1]) + 1);
  }
  // hub = 最大社区；度数为 0 的社区（无跨区耦合）挂到 hub，避免被斥力甩飞成离群点。
  let hub = commOrder[0];
  let hubSize = -1;
  for (const c of commOrder) {
    const sz = byComm.get(c).length;
    if (sz > hubSize) {
      hubSize = sz;
      hub = c;
    }
  }
  for (const c of commOrder) {
    if (c !== hub && commDegree.get(c) === 0) commLinks.push([c, hub]);
  }

  let centers = {};
  if (commOrder.length === 1) {
    centers[commOrder[0]] = { x: 0, y: 0 };
  } else {
    // 宏观用更铺开的物理（更强斥力 + 更长弹簧），城市间留白、避免挤成毛线球。
    centers = runForce(commOrder, commLinks, Math.max(iterations, 600), rng, {
      gravity: -22,
      springLength: 90,
      springCoefficient: 0.6,
    });
    // 缩放到社区尺度：中位最近邻间距 ~ 最大社区对角 + gap（对离群点稳健）。
    let maxDiag = 0;
    for (const c of commOrder) {
      const bx = commBox.get(c);
      maxDiag = Math.max(maxDiag, Math.hypot(bx.w, bx.h));
    }
    const macroPitch = maxDiag + communityGap;
    const medNN = medianNearest(commOrder.map((c) => centers[c]));
    const scale = medNN > 1e-9 ? macroPitch / medNN : 1;
    for (const c of commOrder) {
      centers[c] = { x: centers[c].x * scale, y: centers[c].y * scale };
    }
  }

  const outCommunities = commOrder.map((c) => ({
    id: c,
    w: commBox.get(c).w,
    h: commBox.get(c).h,
    cx: centers[c].x,
    cy: centers[c].y,
  }));

  process.stdout.write(JSON.stringify({ nodes: outNodes, communities: outCommunities }));
}

main();
