// Node ELK 地图布局 CLI（ADR 0023 修订 R / 设计 R-D4）。
//
// 协议：stdin 收 LayoutRequest proto bytes，stdout 吐 LayoutResponse proto bytes
// （对齐本仓 polyglot worker 既定模式：proto in/out，Go shell 调）。
//
// 算法（compound 分层，避免单次 5 万节点巨图）：
//   1. 按社区分别跑 ELK（elk.algorithm=layered + elk.edgeRouting=ORTHOGONAL），
//      每社区文件数有界 → 文件相对坐标 + 容器尺寸 + 社区内边路由（本地坐标）。
//   2. 顶层把每个社区当作一个节点（尺寸 = 容器尺寸）再跑一遍 ELK → 社区世界坐标
//      + 社区间边路由（世界坐标）。
//   3. 组装：把各社区的文件坐标与社区内边路由平移到社区世界位置；社区间边路由已是
//      世界坐标。
//
// 确定性：固定 elk.randomSeed + 全部输入按 id 排序 → 给定输入序产出稳定。
import * as fs from "fs";
import * as path from "path";
import * as protobuf from "protobufjs";
// elk.bundled.js 自带算法，Node 下无需 Web Worker。
// eslint-disable-next-line @typescript-eslint/no-var-requires
const ELK = require("elkjs/lib/elk.bundled.js");

interface EdgeInput {
  sourceId: string;
  targetId: string;
  semanticClass: string;
  weight: number;
}

interface NodeInput {
  id: string;
  width: number;
  height: number;
}

interface CommunityInput {
  id: string;
  files: NodeInput[];
  intraEdges: EdgeInput[];
  nodeCount: number;
}

interface LayoutParams {
  nodeSpacing: number;
  layerSpacing: number;
  communityPadding: number;
  communityGap: number;
  cornerRadius: number;
}

interface LayoutRequest {
  communities: CommunityInput[];
  interEdges: EdgeInput[];
  params?: LayoutParams;
}

interface Point {
  x: number;
  y: number;
}

interface ElkEdgeSection {
  startPoint: Point;
  endPoint: Point;
  bendPoints?: Point[];
}

interface ElkEdge {
  id: string;
  sources: string[];
  targets: string[];
  sections?: ElkEdgeSection[];
}

interface ElkNode {
  id: string;
  width?: number;
  height?: number;
  x?: number;
  y?: number;
  children?: ElkNode[];
  edges?: ElkEdge[];
  layoutOptions?: Record<string, string>;
}

interface RoutedEdgeOut {
  sourceId: string;
  targetId: string;
  semanticClass: string;
  crossCommunity: boolean;
  points: number[];
  sourcePortX: number;
  sourcePortY: number;
  targetPortX: number;
  targetPortY: number;
  arrow: number;
  weight: number;
  communityA: string;
  communityB: string;
}

const DEFAULT_PARAMS: LayoutParams = {
  nodeSpacing: 60,
  layerSpacing: 80,
  communityPadding: 48,
  communityGap: 160,
  cornerRadius: 12,
};

// 社区内/间布局共用的确定性 ELK 选项。layered + 正交端口边路由 = 蓝图美学。
function baseLayoutOptions(p: LayoutParams): Record<string, string> {
  return {
    "elk.algorithm": "layered",
    "elk.direction": "RIGHT",
    "elk.edgeRouting": "ORTHOGONAL",
    "elk.randomSeed": "1",
    "elk.layered.crossingMinimization.semiInteractive": "false",
    "elk.spacing.nodeNode": String(p.nodeSpacing),
    "elk.layered.spacing.nodeNodeBetweenLayers": String(p.layerSpacing),
    "elk.spacing.edgeNode": String(Math.max(p.nodeSpacing / 2, 1)),
    "elk.spacing.edgeEdge": String(Math.max(p.nodeSpacing / 3, 1)),
    "elk.layered.spacing.edgeNodeBetweenLayers": String(Math.max(p.layerSpacing / 2, 1)),
  };
}

function sortEdges(edges: EdgeInput[]): EdgeInput[] {
  return [...edges].sort((a, b) => {
    if (a.sourceId !== b.sourceId) return a.sourceId < b.sourceId ? -1 : 1;
    if (a.targetId !== b.targetId) return a.targetId < b.targetId ? -1 : 1;
    return a.semanticClass < b.semanticClass ? -1 : a.semanticClass > b.semanticClass ? 1 : 0;
  });
}

function sortNodes(nodes: NodeInput[]): NodeInput[] {
  return [...nodes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

// 从 ELK 边 section 抽出有序折线点（起点 + bendPoints + 终点），并附 dx/dy 偏移。
function sectionPoints(section: ElkEdgeSection, dx: number, dy: number): number[] {
  const pts: number[] = [];
  const push = (pt: Point) => {
    pts.push(pt.x + dx, pt.y + dy);
  };
  push(section.startPoint);
  for (const bp of section.bendPoints ?? []) {
    push(bp);
  }
  push(section.endPoint);
  return pts;
}

// arrowDir 按折线最后一段方向给目标端箭头朝向：0 none,1 +x,2 -x,3 +y,4 -y。
function arrowDir(points: number[]): number {
  if (points.length < 4) return 0;
  const x1 = points[points.length - 4];
  const y1 = points[points.length - 3];
  const x2 = points[points.length - 2];
  const y2 = points[points.length - 1];
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx > 0) return 1;
    if (dx < 0) return 2;
    return 0;
  }
  if (dy > 0) return 3;
  if (dy < 0) return 4;
  return 0;
}

// communityPair 返回 (A,B) 字典序对，对齐旧 trunk id 习惯。
function communityPair(a: string, b: string): [string, string] {
  return a <= b ? [a, b] : [b, a];
}

// localLayout 是单社区 ELK 布局产物（本地坐标，原点 0,0）。
interface LocalLayout {
  width: number;
  height: number;
  files: Map<string, { x: number; y: number; w: number; h: number }>;
  edges: RoutedEdgeOut[]; // 本地坐标，sourcePort/points 待平移
}

async function layoutCommunity(elk: any, comm: CommunityInput, p: LayoutParams): Promise<LocalLayout> {
  const files = sortNodes(comm.files);
  const intra = sortEdges(comm.intraEdges).filter((e) => e.sourceId !== e.targetId);

  if (files.length === 0) {
    // 空社区：给一个最小容器，顶层仍可摆位。
    return { width: p.nodeSpacing * 2, height: p.nodeSpacing * 2, files: new Map(), edges: [] };
  }

  const fileSet = new Set(files.map((f) => f.id));
  const graph: ElkNode = {
    id: `comm:${comm.id}`,
    layoutOptions: { ...baseLayoutOptions(p), "elk.padding": `[top=${p.communityPadding},left=${p.communityPadding},bottom=${p.communityPadding},right=${p.communityPadding}]` },
    children: files.map((f) => ({ id: f.id, width: f.width, height: f.height })),
    edges: intra
      .filter((e) => fileSet.has(e.sourceId) && fileSet.has(e.targetId))
      .map((e, i) => ({ id: `e${i}`, sources: [e.sourceId], targets: [e.targetId] })),
  };

  const res: ElkNode = await elk.layout(graph);
  const fileRects = new Map<string, { x: number; y: number; w: number; h: number }>();
  for (const c of res.children ?? []) {
    fileRects.set(c.id, { x: c.x ?? 0, y: c.y ?? 0, w: c.width ?? 0, h: c.height ?? 0 });
  }

  const edgeInputs = graph.edges ?? [];
  const routed: RoutedEdgeOut[] = [];
  const resEdges = res.edges ?? [];
  for (let i = 0; i < resEdges.length; i += 1) {
    const re = resEdges[i];
    const meta = intra.filter((e) => fileSet.has(e.sourceId) && fileSet.has(e.targetId))[
      Number(re.id.replace(/^e/, ""))
    ];
    if (!meta || !re.sections || re.sections.length === 0) continue;
    const pts = sectionPoints(re.sections[0], 0, 0);
    const s = re.sections[0];
    routed.push({
      sourceId: meta.sourceId,
      targetId: meta.targetId,
      semanticClass: meta.semanticClass,
      crossCommunity: false,
      points: pts,
      sourcePortX: s.startPoint.x,
      sourcePortY: s.startPoint.y,
      targetPortX: s.endPoint.x,
      targetPortY: s.endPoint.y,
      arrow: arrowDir(pts),
      weight: meta.weight,
      communityA: "",
      communityB: "",
    });
  }
  void edgeInputs;
  return { width: res.width ?? 0, height: res.height ?? 0, files: fileRects, edges: routed };
}

async function run(request: LayoutRequest): Promise<any> {
  const p: LayoutParams = { ...DEFAULT_PARAMS, ...(request.params ?? {}) };
  const elk = new ELK();

  // 1. 按社区分别跑 ELK（确定性：社区按 id 排序）。
  const communities = [...request.communities].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const locals = new Map<string, LocalLayout>();
  for (const comm of communities) {
    locals.set(comm.id, await layoutCommunity(elk, comm, p));
  }

  // 2. 顶层把每个社区当节点（尺寸 = 容器尺寸）再跑 ELK → 社区世界坐标 + 社区间边路由。
  const interEdges = sortEdges(request.interEdges).filter((e) => e.sourceId !== e.targetId);
  const commIds = communities.map((c) => c.id);
  const commIdSet = new Set(commIds);
  const topGraph: ElkNode = {
    id: "root",
    layoutOptions: { ...baseLayoutOptions(p), "elk.spacing.nodeNode": String(p.communityGap), "elk.layered.spacing.nodeNodeBetweenLayers": String(p.communityGap) },
    children: communities.map((c) => {
      const l = locals.get(c.id)!;
      return { id: c.id, width: Math.max(l.width, 1), height: Math.max(l.height, 1) };
    }),
    edges: interEdges
      .filter((e) => commIdSet.has(e.sourceId) && commIdSet.has(e.targetId))
      .map((e, i) => ({ id: `t${i}`, sources: [e.sourceId], targets: [e.targetId] })),
  };

  const topRes: ElkNode = await elk.layout(topGraph);
  const commWorld = new Map<string, { x: number; y: number; w: number; h: number }>();
  for (const c of topRes.children ?? []) {
    commWorld.set(c.id, { x: c.x ?? 0, y: c.y ?? 0, w: c.width ?? 0, h: c.height ?? 0 });
  }

  // 3. 组装世界坐标。
  const containers: any[] = [];
  const nodesOut: any[] = [];
  const edgesOut: RoutedEdgeOut[] = [];

  for (const comm of communities) {
    const world = commWorld.get(comm.id) ?? { x: 0, y: 0, w: 0, h: 0 };
    const local = locals.get(comm.id)!;
    containers.push({ id: comm.id, x: world.x, y: world.y, w: world.w, h: world.h });
    const sortedFiles = sortNodes(comm.files);
    for (const f of sortedFiles) {
      const r = local.files.get(f.id);
      if (!r) continue;
      nodesOut.push({ id: f.id, communityId: comm.id, x: world.x + r.x, y: world.y + r.y, w: r.w, h: r.h });
    }
    // 社区内边：本地坐标平移到社区世界位置。
    for (const e of local.edges) {
      const pts = e.points.slice();
      for (let i = 0; i < pts.length; i += 2) {
        pts[i] += world.x;
        pts[i + 1] += world.y;
      }
      edgesOut.push({
        ...e,
        points: pts,
        sourcePortX: e.sourcePortX + world.x,
        sourcePortY: e.sourcePortY + world.y,
        targetPortX: e.targetPortX + world.x,
        targetPortY: e.targetPortY + world.y,
      });
    }
  }

  // 社区间边：来自顶层 ELK，已是世界坐标。
  const topEdges = topRes.edges ?? [];
  const topMeta = interEdges.filter((e) => commIdSet.has(e.sourceId) && commIdSet.has(e.targetId));
  for (let i = 0; i < topEdges.length; i += 1) {
    const re = topEdges[i];
    const meta = topMeta[Number(re.id.replace(/^t/, ""))];
    if (!meta || !re.sections || re.sections.length === 0) continue;
    const pts = sectionPoints(re.sections[0], 0, 0);
    const s = re.sections[0];
    const [ca, cb] = communityPair(meta.sourceId, meta.targetId);
    edgesOut.push({
      sourceId: meta.sourceId,
      targetId: meta.targetId,
      semanticClass: meta.semanticClass,
      crossCommunity: true,
      points: pts,
      sourcePortX: s.startPoint.x,
      sourcePortY: s.startPoint.y,
      targetPortX: s.endPoint.x,
      targetPortY: s.endPoint.y,
      arrow: arrowDir(pts),
      weight: meta.weight,
      communityA: ca,
      communityB: cb,
    });
  }

  // 确定性输出排序。
  containers.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  nodesOut.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  edgesOut.sort((a, b) => {
    if (a.sourceId !== b.sourceId) return a.sourceId < b.sourceId ? -1 : 1;
    if (a.targetId !== b.targetId) return a.targetId < b.targetId ? -1 : 1;
    return a.semanticClass < b.semanticClass ? -1 : a.semanticClass > b.semanticClass ? 1 : 0;
  });

  return { containers, nodes: nodesOut, edges: edgesOut };
}

async function readStdin(): Promise<Buffer> {
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    process.stdin.on("data", (c) => chunks.push(Buffer.from(c)));
    process.stdin.on("end", () => resolve(Buffer.concat(chunks)));
    process.stdin.on("error", reject);
  });
}

function findProtoPath(): string {
  const candidates = [
    process.env.LAYOUT_ELK_PROTO ?? "",
    path.resolve(__dirname, "../proto/maplayout/v1/layout.proto"),
    path.resolve(process.cwd(), "proto/maplayout/v1/layout.proto"),
    path.resolve(process.cwd(), "../../../proto/maplayout/v1/layout.proto"),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(`layout.proto not found; tried ${candidates.join(", ")}`);
}

async function loadProto(): Promise<protobuf.Root> {
  const protoPath = findProtoPath();
  const root = new protobuf.Root();
  const protobufRoot = path.dirname(require.resolve("protobufjs/package.json"));
  root.resolvePath = (origin, target) => {
    if (target.startsWith("google/protobuf/")) {
      return path.join(protobufRoot, target);
    }
    if (path.isAbsolute(target)) {
      return target;
    }
    return path.resolve(path.dirname(origin), target);
  };
  await root.load(protoPath, { keepCase: false });
  root.resolveAll();
  return root;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  let emit = "proto";
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--emit") emit = args[++i] ?? "";
    else if (args[i] === "--help" || args[i] === "-h") throw new Error("usage: node index.js --emit proto < request.pb");
  }
  if (emit !== "proto") {
    throw new Error(`unsupported --emit ${emit}; only proto is supported`);
  }

  const root = await loadProto();
  const LayoutRequest = root.lookupType("codescalpel.maplayout.v1.LayoutRequest");
  const LayoutResponse = root.lookupType("codescalpel.maplayout.v1.LayoutResponse");

  const input = await readStdin();
  const request = LayoutRequest.toObject(LayoutRequest.decode(input), {
    longs: Number,
    defaults: true,
    arrays: true,
  }) as LayoutRequest;

  const result = await run(request);

  const message = LayoutResponse.fromObject(result);
  const err = LayoutResponse.verify(message);
  if (err) {
    throw new Error(`invalid LayoutResponse: ${err}`);
  }
  const buffer = LayoutResponse.encode(message).finish();
  process.stdout.write(buffer);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.stack ?? err.message : String(err);
  console.error(message);
  process.exit(1);
});
