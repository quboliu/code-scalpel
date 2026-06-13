"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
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
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const protobuf = __importStar(require("protobufjs"));
// elk.bundled.js 自带算法，Node 下无需 Web Worker。
// eslint-disable-next-line @typescript-eslint/no-var-requires
const ELK = require("elkjs/lib/elk.bundled.js");
const DEFAULT_PARAMS = {
    nodeSpacing: 60,
    layerSpacing: 80,
    communityPadding: 48,
    communityGap: 160,
    cornerRadius: 12,
};
// 社区内/间布局共用的确定性 ELK 选项。layered + 正交端口边路由 = 蓝图美学。
function baseLayoutOptions(p) {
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
function sortEdges(edges) {
    return [...edges].sort((a, b) => {
        if (a.sourceId !== b.sourceId)
            return a.sourceId < b.sourceId ? -1 : 1;
        if (a.targetId !== b.targetId)
            return a.targetId < b.targetId ? -1 : 1;
        return a.semanticClass < b.semanticClass ? -1 : a.semanticClass > b.semanticClass ? 1 : 0;
    });
}
function sortNodes(nodes) {
    return [...nodes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
// 从 ELK 边 section 抽出有序折线点（起点 + bendPoints + 终点），并附 dx/dy 偏移。
function sectionPoints(section, dx, dy) {
    const pts = [];
    const push = (pt) => {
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
function arrowDir(points) {
    if (points.length < 4)
        return 0;
    const x1 = points[points.length - 4];
    const y1 = points[points.length - 3];
    const x2 = points[points.length - 2];
    const y2 = points[points.length - 1];
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (Math.abs(dx) >= Math.abs(dy)) {
        if (dx > 0)
            return 1;
        if (dx < 0)
            return 2;
        return 0;
    }
    if (dy > 0)
        return 3;
    if (dy < 0)
        return 4;
    return 0;
}
// communityPair 返回 (A,B) 字典序对，对齐旧 trunk id 习惯。
function communityPair(a, b) {
    return a <= b ? [a, b] : [b, a];
}
async function layoutCommunity(elk, comm, p) {
    const files = sortNodes(comm.files);
    const intra = sortEdges(comm.intraEdges).filter((e) => e.sourceId !== e.targetId);
    if (files.length === 0) {
        // 空社区：给一个最小容器，顶层仍可摆位。
        return { width: p.nodeSpacing * 2, height: p.nodeSpacing * 2, files: new Map(), edges: [] };
    }
    const fileSet = new Set(files.map((f) => f.id));
    const graph = {
        id: `comm:${comm.id}`,
        layoutOptions: { ...baseLayoutOptions(p), "elk.padding": `[top=${p.communityPadding},left=${p.communityPadding},bottom=${p.communityPadding},right=${p.communityPadding}]` },
        children: files.map((f) => ({ id: f.id, width: f.width, height: f.height })),
        edges: intra
            .filter((e) => fileSet.has(e.sourceId) && fileSet.has(e.targetId))
            .map((e, i) => ({ id: `e${i}`, sources: [e.sourceId], targets: [e.targetId] })),
    };
    const res = await elk.layout(graph);
    const fileRects = new Map();
    for (const c of res.children ?? []) {
        fileRects.set(c.id, { x: c.x ?? 0, y: c.y ?? 0, w: c.width ?? 0, h: c.height ?? 0 });
    }
    const edgeInputs = graph.edges ?? [];
    const routed = [];
    const resEdges = res.edges ?? [];
    for (let i = 0; i < resEdges.length; i += 1) {
        const re = resEdges[i];
        const meta = intra.filter((e) => fileSet.has(e.sourceId) && fileSet.has(e.targetId))[Number(re.id.replace(/^e/, ""))];
        if (!meta || !re.sections || re.sections.length === 0)
            continue;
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
async function run(request) {
    const p = { ...DEFAULT_PARAMS, ...(request.params ?? {}) };
    const elk = new ELK();
    // 1. 按社区分别跑 ELK（确定性：社区按 id 排序）。
    const communities = [...request.communities].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const locals = new Map();
    for (const comm of communities) {
        locals.set(comm.id, await layoutCommunity(elk, comm, p));
    }
    // 2. 顶层把每个社区当节点（尺寸 = 容器尺寸）再跑 ELK → 社区世界坐标 + 社区间边路由。
    const interEdges = sortEdges(request.interEdges).filter((e) => e.sourceId !== e.targetId);
    const commIds = communities.map((c) => c.id);
    const commIdSet = new Set(commIds);
    const topGraph = {
        id: "root",
        layoutOptions: { ...baseLayoutOptions(p), "elk.spacing.nodeNode": String(p.communityGap), "elk.layered.spacing.nodeNodeBetweenLayers": String(p.communityGap) },
        children: communities.map((c) => {
            const l = locals.get(c.id);
            return { id: c.id, width: Math.max(l.width, 1), height: Math.max(l.height, 1) };
        }),
        edges: interEdges
            .filter((e) => commIdSet.has(e.sourceId) && commIdSet.has(e.targetId))
            .map((e, i) => ({ id: `t${i}`, sources: [e.sourceId], targets: [e.targetId] })),
    };
    const topRes = await elk.layout(topGraph);
    const commWorld = new Map();
    for (const c of topRes.children ?? []) {
        commWorld.set(c.id, { x: c.x ?? 0, y: c.y ?? 0, w: c.width ?? 0, h: c.height ?? 0 });
    }
    // 3. 组装世界坐标。
    const containers = [];
    const nodesOut = [];
    const edgesOut = [];
    for (const comm of communities) {
        const world = commWorld.get(comm.id) ?? { x: 0, y: 0, w: 0, h: 0 };
        const local = locals.get(comm.id);
        containers.push({ id: comm.id, x: world.x, y: world.y, w: world.w, h: world.h });
        const sortedFiles = sortNodes(comm.files);
        for (const f of sortedFiles) {
            const r = local.files.get(f.id);
            if (!r)
                continue;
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
        if (!meta || !re.sections || re.sections.length === 0)
            continue;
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
        if (a.sourceId !== b.sourceId)
            return a.sourceId < b.sourceId ? -1 : 1;
        if (a.targetId !== b.targetId)
            return a.targetId < b.targetId ? -1 : 1;
        return a.semanticClass < b.semanticClass ? -1 : a.semanticClass > b.semanticClass ? 1 : 0;
    });
    return { containers, nodes: nodesOut, edges: edgesOut };
}
async function readStdin() {
    const chunks = [];
    return new Promise((resolve, reject) => {
        process.stdin.on("data", (c) => chunks.push(Buffer.from(c)));
        process.stdin.on("end", () => resolve(Buffer.concat(chunks)));
        process.stdin.on("error", reject);
    });
}
function findProtoPath() {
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
async function loadProto() {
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
async function main() {
    const args = process.argv.slice(2);
    let emit = "proto";
    for (let i = 0; i < args.length; i += 1) {
        if (args[i] === "--emit")
            emit = args[++i] ?? "";
        else if (args[i] === "--help" || args[i] === "-h")
            throw new Error("usage: node index.js --emit proto < request.pb");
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
    });
    const result = await run(request);
    const message = LayoutResponse.fromObject(result);
    const err = LayoutResponse.verify(message);
    if (err) {
        throw new Error(`invalid LayoutResponse: ${err}`);
    }
    const buffer = LayoutResponse.encode(message).finish();
    process.stdout.write(buffer);
}
main().catch((err) => {
    const message = err instanceof Error ? err.stack ?? err.message : String(err);
    console.error(message);
    process.exit(1);
});
