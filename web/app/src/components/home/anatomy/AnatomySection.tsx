import React from "react";
import Link from "next/link";
import { Sketch, SketchRect, roundRectD } from "./sketch";
import "./anatomy.css";

/* ============================================================================
 * 复刻 anatomy.png 的「CODE DISSECTED · 代码地层解剖」section。
 *
 * 关键 2 点(用户反馈):
 *  ① 质感 —— 用 rough.js(Excalidraw 底层引擎)画手绘风的切片轮廓与节点框。
 *  ② 角度 —— 整叠地层用 CSS 3D 斜投影(perspective + rotateX/rotateZ),
 *     让四片读作「被手术刀水平切开后向下爆炸分层」的倾斜实体,而非平摊的卡片。
 *
 * 内容(代码/节点/连线)仍以设计稿 1536×1024 frame 坐标排版,整组随平面一起倾斜。
 * diagram SVG viewBox 截取 490..1500(宽1010) × 100..800(高700)。
 * ==========================================================================*/

/* --------- 可复现伪随机 + 手撕波浪边(作为 rough 的基础轮廓) --------- */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function wave(
  x0: number,
  x1: number,
  y: number,
  amp: number,
  seg: number,
  rnd: () => number,
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const x = x0 + (x1 - x0) * t;
    const k = Math.sin(Math.PI * t);
    const yy = y + (rnd() * 2 - 1) * amp * (0.4 + 0.6 * k);
    pts.push([x, yy]);
  }
  return pts;
}
function poly(pts: [number, number][], move: boolean): string {
  let d = move ? `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} ` : "";
  for (let i = move ? 1 : 0; i < pts.length; i++)
    d += `L ${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} `;
  return d;
}
/* 二次贝塞尔采样为折线点(把顶面底角的 Q 圆角离散化,供厚度条挤出复用,
 * 使顶面圆角与侧厚条共用同一组端点 → 圆角处轮廓连续不裂开)。 */
function qSample(
  a: [number, number],
  ctrl: [number, number],
  b: [number, number],
  n: number,
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const mt = 1 - t;
    pts.push([
      mt * mt * a[0] + 2 * mt * t * ctrl[0] + t * t * b[0],
      mt * mt * a[1] + 2 * mt * t * ctrl[1] + t * t * b[1],
    ]);
  }
  return pts;
}

/* 切片几何:每片 = 梯形(底边满宽 + 顶边每侧内收 inset = SLANT × 片高)。
 * inset 与片高成正比 → 各片同侧斜边「斜率相同 = 互相平行」(平行/斜投影,非透视会聚)。
 * 底边全部满宽(x0..x1)→ 四片底边等宽。返回顶面闭合 path + 底沿撕边点(供侧厚条复用)。 */
const SLANT = 0.26; // 侧边斜率(每下降 1 单位向外 0.26):四片统一 → 平行
function buildSlab(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  seed: number,
  botAmp = 3.2,
  topAmp = 3.2,
  slant = SLANT,
  cornerR = 0, // 底部两角磨损圆角半径(0=直角)
) {
  const dx = x1 - x0;
  const seg = Math.max(7, Math.round(dx / 60));
  const inset = slant * (y1 - y0); // 顶边每侧内收量(正比片高 → 斜边平行)
  const top = wave(x0 + inset, x1 - inset, y0, topAmp, seg, rng(seed)); // 顶边窄
  const bot = wave(x1, x0, y1, botAmp, seg, rng(seed + 777)); // 底边满宽
  const P = (p: [number, number]) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  let facePath: string;
  let ribbonBot = bot; // 厚度带跟随的底沿(圆角时收进两端,避免缎带在圆角外露出=封条脱落感)
  let corners:
    | {
        p1: [number, number];
        p2: [number, number];
        p3: [number, number];
        p4: [number, number];
        BR: [number, number];
        BL: [number, number];
      }
    | undefined;
  if (cornerR > 0 && bot.length > 3) {
    // 在底部 BR / BL 两角各做一段 Q 圆角(磨损感)
    const norm = (a: number, b: number): [number, number] => {
      const l = Math.hypot(a, b) || 1;
      return [a / l, b / l];
    };
    const TRp = top[top.length - 1];
    const TLp = top[0];
    const BR = bot[0];
    const BL = bot[bot.length - 1];
    const nUpR = norm(TRp[0] - BR[0], TRp[1] - BR[1]); // BR→TR(上右斜边)
    const nInR = norm(bot[1][0] - BR[0], bot[1][1] - BR[1]); // BR→底内
    const nInL = norm(bot[bot.length - 2][0] - BL[0], bot[bot.length - 2][1] - BL[1]);
    const nUpL = norm(TLp[0] - BL[0], TLp[1] - BL[1]); // BL→TL(上左斜边)
    const p1: [number, number] = [BR[0] + nUpR[0] * cornerR, BR[1] + nUpR[1] * cornerR];
    const p2: [number, number] = [BR[0] + nInR[0] * cornerR, BR[1] + nInR[1] * cornerR];
    const p3: [number, number] = [BL[0] + nInL[0] * cornerR, BL[1] + nInL[1] * cornerR];
    const p4: [number, number] = [BL[0] + nUpL[0] * cornerR, BL[1] + nUpL[1] * cornerR];
    facePath =
      poly(top, true) + // TL→TR
      `L ${P(p1)} ` + // 下右斜边到 BR 前
      `Q ${P(BR)} ${P(p2)} ` + // 磨圆 BR
      poly(bot.slice(1, bot.length - 1), false) + // 底边中段
      `L ${P(p3)} ` + // 到 BL 前
      `Q ${P(BL)} ${P(p4)} ` + // 磨圆 BL
      `L ${P(TLp)} Z`; // 上左斜边回 TL
    // 缎带底沿改用「两端收进圆角」的版本,与圆角面对齐,不再有缎带尖角外露
    ribbonBot = [p2, ...bot.slice(1, bot.length - 1), p3];
    corners = { p1, p2, p3, p4, BR, BL };
  } else {
    facePath =
      poly(top, true) +
      `L ${x1.toFixed(1)} ${y1.toFixed(1)} ` +
      poly(bot, false) +
      `L ${(x0 + inset).toFixed(1)} ${top[0][1].toFixed(1)} Z`;
  }
  return { facePath, bot, ribbonBot, top, inset, corners };
}

/* 侧厚条/切面 = 跟随撕边的缎带 */
function ribbonPath(bot: [number, number][], h: number): string {
  const offset: [number, number][] = bot.map(([x, y], i) => {
    const t = i / (bot.length - 1);
    const skew = 3 + 3 * (1 - t);
    return [x + 2, y + h + skew - 3];
  });
  const rev = [...offset].reverse();
  return poly(bot, true) + `L ${rev[0][0]} ${rev[0][1]} ` + poly(rev, false) + "Z";
}

/* --------- 切片几何表(frame 1536×1024) ---------
 * 调整1:四片同宽同左右缘(x 500–1340)竖直对齐成一摞。
 * 调整2:源码厚砖 band28;AST/CALL = 源码/4 ≈7;DATAFLOW 更薄 ≈4。
 * 调整3:下三片顶部留「空白被压区」并与上一片纵向重叠 ——
 *        源码、AST 全露;CALL 被 AST 压住上部、DATA 被 CALL 压住上部,各只露下半。
 *        内容(节点)排在各片露出的下半,被压住的只是空白边距。 */
const SLABS = {
  // 每片 = [空白顶(被上一片压住)] + [内容] + [空白底(压住下一片)]。
  // 上一片的「空白底」正好盖住下一片的「空白顶」,内容区互不遮挡、完整可读。
  // 一摞往后推开的书:居中对称(cx≈940),自下而上两缘各内收 25px(上窄下宽)
  // → 左右两缘都成明显阶梯;源码最窄/最厚(最顶/最远),DATAFLOW 最宽/最薄(最底/最近)。
  // 四片「底边等宽」(同一 x0/x1=520–1360)。slant=每片顶边内收斜率:
  // 源码块用小 slant(≈v21 那种较饱满、不被掐窄的样子);AST/CALL/DATA 用全 slant
  // (本版梯形 + 斜边平行)。y/band/seed、叠压、画法保留 v17。
  // 源码块回退到 v17 的样子:更窄(575–1305)+ 近乎方正(小 slant)→ 下面 AST 的顶边
  // 反而比源码底边更宽、探出在外 = v17 的源码↔AST 边界关系。
  // 下三片保持本版:底边等宽(520–1360)+ 梯形(slant 0.26)+ 斜边平行 + 叠压。
  // 源码块:略宽一点(563–1317)让台阶更明显一点点 + 梯形,slant 0.30;文字另行 skew 与左斜边平行。
  source: { x0: 563, x1: 1317, y0: 114, y1: 298, band: 38, seed: 11, slant: 0.3 },
  ast: { x0: 520, x1: 1360, y0: 340, y1: 536, band: 7, seed: 23, slant: 0.26 },
  call: { x0: 520, x1: 1360, y0: 479, y1: 668, band: 7, seed: 37, slant: 0.26 },
  data: { x0: 520, x1: 1360, y0: 587, y1: 766, band: 4, seed: 53, slant: 0.26 },
};

/* ======================= 源码文本 ======================= */
type Seg = { t: string; kw?: boolean };
const CODE_LINES: Seg[][] = [
  [{ t: "function", kw: true }, { t: " total(items) {" }],
  [{ t: "  let sum = 0;" }],
  [
    { t: "  " },
    { t: "for", kw: true },
    { t: " (" },
    { t: "const", kw: true },
    { t: " item of items) {" },
  ],
  [{ t: "    " }, { t: "if", kw: true }, { t: " (item.active) {" }],
  [{ t: "      sum += item.price * item.qty;" }],
  [{ t: "    }" }],
  [{ t: "  }" }],
  [{ t: "  " }, { t: "return", kw: true }, { t: " sum;" }],
  [{ t: "}" }],
];

function SourceCode() {
  const lnX = 612;
  const codeX = 632;
  const y0 = 142;
  const lh = 18.6;
  return (
    <g fontFamily="var(--mono)">
      {CODE_LINES.map((_, i) => (
        <text
          key={`ln${i}`}
          x={lnX}
          y={y0 + i * lh}
          fontSize={14}
          fill="#9AA0A6"
          textAnchor="end"
        >
          {i + 1}
        </text>
      ))}
      {CODE_LINES.map((segs, i) => (
        <text key={`code${i}`} x={codeX} y={y0 + i * lh} fontSize={14.6} xmlSpace="preserve">
          {segs.map((s, j) => (
            <tspan key={j} fill={s.kw ? "#2F6BD8" : "#1A1D21"} xmlSpace="preserve">
              {s.t}
            </tspan>
          ))}
        </text>
      ))}
    </g>
  );
}

/* ======================= AST 树 ======================= */
type AstNode = { ty: string; sub?: string; cx: number; cy: number; w: number };
const AST: AstNode[] = [
  { ty: "FunctionDeclaration", cx: 790, cy: 359, w: 126 },
  { ty: "Identifier", sub: "total", cx: 648, cy: 399, w: 78 },
  { ty: "Parameter", sub: "items", cx: 746, cy: 399, w: 84 },
  { ty: "BlockStatement", cx: 932, cy: 399, w: 112 },
  { ty: "VariableDeclaration", sub: "sum", cx: 840, cy: 439, w: 124 },
  { ty: "ForOfStatement", cx: 962, cy: 439, w: 100 },
  { ty: "ReturnStatement", sub: "sum", cx: 1102, cy: 439, w: 114 },
  { ty: "Identifier", sub: "item", cx: 882, cy: 479, w: 80 },
  { ty: "Identifier", sub: "items", cx: 976, cy: 479, w: 84 },
  { ty: "IfStatement", cx: 1076, cy: 479, w: 88 },
  { ty: "MemberExpression", sub: "item.active", cx: 1118, cy: 519, w: 128 },
  { ty: "ExpressionStatement", sub: "sum += …", cx: 1258, cy: 519, w: 136 },
];
const AST_EDGES: [number, number][] = [
  [0, 1], [0, 2], [0, 3], [3, 4], [3, 5], [3, 6], [5, 7], [5, 8], [5, 9], [9, 10], [9, 11],
];
const AST_H = 28;
function orthPath(p: AstNode, c: AstNode): string {
  const py = p.cy + AST_H / 2;
  const cyTop = c.cy - AST_H / 2;
  const shoulder = py + Math.max(6, Math.min(11, (cyTop - py) * 0.55));
  return `M ${p.cx} ${py} V ${shoulder} H ${c.cx} V ${cyTop}`;
}

function AstTree() {
  return (
    <g>
      <g fill="none" stroke="#7C8088" strokeWidth={1.05} strokeLinecap="round" strokeLinejoin="round">
        {AST_EDGES.map(([p, c], i) => (
          <path key={i} d={orthPath(AST[p], AST[c])} markerEnd="url(#aGraySm)" />
        ))}
      </g>
      {AST.map((n, i) => (
        <g key={i}>
          <SketchRect
            x={n.cx - n.w / 2}
            y={n.cy - AST_H / 2}
            w={n.w}
            h={AST_H}
            r={4}
            stroke="#696C66"
            strokeWidth={1.3}
            seed={i * 7 + 3}
            roughness={1.0}
          />
          <text
            x={n.cx}
            y={n.sub ? n.cy - 1 : n.cy + 3.2}
            fontFamily="var(--mono)"
            fontSize={8.6}
            fontWeight={600}
            fill="#1A1D21"
            textAnchor="middle"
          >
            {n.ty}
          </text>
          {n.sub && (
            <text
              x={n.cx}
              y={n.cy + 9.6}
              fontFamily="var(--mono)"
              fontSize={8}
              fill="#54585F"
              textAnchor="middle"
            >
              {n.sub}
            </text>
          )}
        </g>
      ))}
    </g>
  );
}

/* ======================= CALL GRAPH ======================= */
type GNode = { label: string; cx: number; cy: number; w: number; h: number };
const CALL: GNode[] = [
  { label: "total()", cx: 600, cy: 574, w: 92, h: 28 },
  { label: "items[Symbol.iterator]()", cx: 810, cy: 574, w: 164, h: 28 },
  { label: "item.active", cx: 1088, cy: 574, w: 104, h: 28 },
  { label: "item.price * item.qty", cx: 810, cy: 624, w: 168, h: 28 },
  { label: "sum +=", cx: 1088, cy: 624, w: 86, h: 28 },
];

const left = (n: GNode, pad = 0) => n.cx - n.w / 2 - pad;
const right = (n: GNode, pad = 0) => n.cx + n.w / 2 + pad;
const top = (n: GNode, pad = 0) => n.cy - n.h / 2 - pad;
const bottom = (n: GNode, pad = 0) => n.cy + n.h / 2 + pad;

function GLabel({ n }: { n: GNode }) {
  return (
    <text
      x={n.cx}
      y={n.cy + 4}
      fontFamily="var(--mono)"
      fontSize={11}
      fill="#1A1D21"
      textAnchor="middle"
    >
      {n.label}
    </text>
  );
}

function CallGraph() {
  const [t0, t1, ia, mul, sm] = CALL;
  return (
    <g>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path
          d={`M ${right(t0)} ${t0.cy} H ${left(t1)}`}
          stroke="#12B886"
          strokeWidth={1.6}
          markerEnd="url(#aTeal)"
        />
        <path
          d={`M ${right(t1)} ${t1.cy} H ${left(ia)}`}
          stroke="#9CA3AF"
          strokeWidth={1.2}
          strokeDasharray="4 4"
          markerEnd="url(#aGray)"
        />
        <path
          d={`M ${t1.cx} ${bottom(t1)} V ${top(mul)}`}
          stroke="#12B886"
          strokeWidth={1.6}
          markerEnd="url(#aTeal)"
        />
        <path
          d={`M ${right(mul)} ${mul.cy} H ${left(sm)}`}
          stroke="#12B886"
          strokeWidth={1.6}
          markerEnd="url(#aTeal)"
        />
        <path
          d={`M ${ia.cx} ${bottom(ia)} V ${top(sm)}`}
          stroke="#12B886"
          strokeWidth={1.6}
          markerEnd="url(#aTeal)"
        />
        <path
          d={`M ${left(mul)} ${bottom(mul) - 4} C ${720} ${656} ${600} ${656} ${600} ${bottom(t0)}`}
          stroke="#12B886"
          strokeWidth={1.5}
          markerEnd="url(#aTeal)"
        />
      </g>
      {CALL.map((n, i) => (
        <SketchRect
          key={i}
          x={n.cx - n.w / 2}
          y={n.cy - n.h / 2}
          w={n.w}
          h={n.h}
          r={6}
          stroke="#72756C"
          strokeWidth={1.2}
          seed={i * 11 + 5}
        />
      ))}
      {CALL.map((n, i) => (
        <GLabel key={`l${i}`} n={n} />
      ))}
    </g>
  );
}

/* ======================= DATAFLOW ======================= */
const DATA: GNode[] = [
  { label: "items[*].price", cx: 618, cy: 695, w: 118, h: 26 },
  { label: "items[*].qty", cx: 618, cy: 724, w: 118, h: 26 },
  { label: "items[*].active", cx: 618, cy: 757, w: 118, h: 26 },
  { label: "*", cx: 802, cy: 710, w: 42, h: 30 },
  { label: "+", cx: 944, cy: 710, w: 42, h: 30 },
  { label: "?", cx: 802, cy: 757, w: 42, h: 30 },
  { label: "sum (out)", cx: 1132, cy: 729, w: 100, h: 28 },
  { label: "sum", cx: 1036, cy: 754, w: 58, h: 26 },
];

function Dataflow() {
  const [price, qty, active, mul, plus, cond, out, acc] = DATA;
  const joinX = 736;
  const joinY = mul.cy;
  return (
    <g>
      <g fill="none" stroke="#12B886" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
        <path
          d={`M ${right(price)} ${price.cy} C ${joinX - 18} ${price.cy} ${joinX - 18} ${joinY} ${joinX} ${joinY}`}
        />
        <path
          d={`M ${right(qty)} ${qty.cy} C ${joinX - 18} ${qty.cy} ${joinX - 18} ${joinY} ${joinX} ${joinY}`}
        />
        <path
          d={`M ${joinX} ${joinY} H ${left(mul)}`}
          markerEnd="url(#aTeal)"
        />
        <path
          d={`M ${right(mul)} ${mul.cy} H ${left(plus)}`}
          markerEnd="url(#aTeal)"
        />
        <path
          d={`M ${right(active)} ${active.cy} H ${left(cond)}`}
          markerEnd="url(#aTeal)"
        />
        <path
          d={`M ${right(plus)} ${plus.cy} C ${1020} ${plus.cy} ${1032} ${out.cy} ${left(out)} ${out.cy}`}
          markerEnd="url(#aTeal)"
        />
      </g>
      <path
        d={`M ${right(cond)} ${cond.cy} H ${plus.cx} V ${bottom(plus)}`}
        fill="none"
        stroke="#12B886"
        strokeWidth={1.4}
        strokeDasharray="4 4"
        strokeLinecap="round"
        strokeLinejoin="round"
        markerEnd="url(#aTeal)"
      />
      <path
        d={`M ${plus.cx + 8} ${bottom(plus)} C ${plus.cx + 8} ${738} ${acc.cx} ${736} ${acc.cx} ${top(acc)}`}
        fill="none"
        stroke="#12B886"
        strokeWidth={1.3}
        strokeDasharray="3 4"
        strokeLinecap="round"
        strokeLinejoin="round"
        markerEnd="url(#aTeal)"
      />
      {DATA.map((n, i) => (
        <SketchRect
          key={i}
          x={n.cx - n.w / 2}
          y={n.cy - n.h / 2}
          w={n.w}
          h={n.h}
          r={i >= 3 && i <= 5 ? 6 : 6}
          stroke={i === 6 ? "#12B886" : "#72756C"}
          strokeWidth={1.2}
          dashed={i < 3 || i === 7}
          seed={i * 13 + 9}
        />
      ))}
      {DATA.map((n, i) => (
        <text
          key={`l${i}`}
          x={n.cx}
          y={n.cy + (i >= 3 && i <= 5 ? 4.5 : 4)}
          fontFamily="var(--mono)"
          fontSize={i >= 3 && i <= 5 ? 13 : 11}
          fill="#1A1D21"
          textAnchor="middle"
        >
          {n.label}
        </text>
      ))}
    </g>
  );
}

/* ======================= 右侧层标签 ======================= */
function LayerLabel({ cy, title, sub, x = 1356 }: { cy: number; title: string; sub: string; x?: number }) {
  return (
    <g>
      <line x1={x} y1={cy - 18} x2={x} y2={cy + 18} stroke="#C7CAC4" strokeWidth={1.4} />
      <text x={x + 14} y={cy - 1} fontSize={15} fontWeight={700} fill="#0A0A0A" fontFamily="var(--sans)">
        {title}
      </text>
      <text
        x={x + 14}
        y={cy + 14}
        fontSize={10.5}
        fill="#9AA0A6"
        fontFamily="var(--mono)"
        letterSpacing="0.06em"
      >
        {sub}
      </text>
    </g>
  );
}

/* ======================= 单张切片(rough 手绘:侧厚条 + 顶面) ======================= */
function SlabFace({
  cfg,
  grain = false,
}: {
  cfg: { x0: number; x1: number; y0: number; y1: number; band: number; seed: number; slant?: number };
  grain?: boolean;
}) {
  const slab = grain
    ? buildSlab(cfg.x0, cfg.x1, cfg.y0, cfg.y1, cfg.seed, 4.4, 1.0, cfg.slant, 0)
    : buildSlab(cfg.x0, cfg.x1, cfg.y0, cfg.y1, cfg.seed, 3.2, 3.2, cfg.slant, 13);
  const { facePath, bot, ribbonBot } = slab;

  /* ---------------- 源码厚砖(grain):rough 描边 + 颗粒,原逻辑保留 ---------------- */
  if (grain) {
    const band = ribbonPath(ribbonBot, cfg.band);
    // 切面缎带的底沿点(与 ribbonPath 一致),用于画下边硬断线
    const botEdge: [number, number][] = bot.map(([x, y], i) => {
      const t = i / (bot.length - 1);
      const skew = 3 + 3 * (1 - t);
      return [x + 2, y + cfg.band + skew - 3];
    });
    return (
      <g filter="url(#slabShadow)">
        <Sketch
          d={band}
          opts={{ roughness: 1.4, bowing: 0.9, stroke: "#74766F", strokeWidth: 1.4, fill: "#C6C8C2", fillStyle: "solid", seed: cfg.seed + 31, preserveVertices: true }}
        />
        <path d={band} fill="url(#grain)" opacity={1} />
        <path d={band} fill="url(#grainCoarse)" opacity={1} />
        <path d={band} fill="url(#contactShade)" opacity={0.14} />
        {/* 切面上沿 + 下沿:两条明确硬断线(硬切面,边界不雾化) */}
        <Sketch d={poly(bot, true)} opts={{ roughness: 1.4, bowing: 1, stroke: "#6B6D67", strokeWidth: 1.6, fill: "none", seed: cfg.seed + 91 }} />
        <Sketch d={poly(botEdge, true)} opts={{ roughness: 1.3, bowing: 0.9, stroke: "#7E807A", strokeWidth: 1.3, fill: "none", seed: cfg.seed + 113 }} />
        {/* 顶面(rough 手绘墨线轮廓 + 实白填充) */}
        <Sketch
          d={facePath}
          opts={{ roughness: 0.9, bowing: 0.9, stroke: "#8C8E87", strokeWidth: 1.25, fill: "#FFFFFF", fillStyle: "solid", seed: cfg.seed, preserveVertices: true }}
        />
        <path d={facePath} fill="url(#grain)" opacity={0.03} />
      </g>
    );
  }

  /* ---------------- 下三片(AST/CALL/DATAFLOW):闭合 3D 体块 ----------------
   * 旧实现把厚度缎带的端点收进顶面圆角内侧(p2/p3),BR/BL 真实底角下方没有厚度,
   * 看起来像「封条脱落 / 分层裂开」。Codex 上一轮加 rightCap/leftCap/rightSeal 仍无效,
   * 因为缎带本身没有覆盖到底角。
   *
   * 新实现:取顶面底沿的完整 silhouette —— 右斜边 p1 →(圆角 Q 到 BR)→ p2 → 底边中段
   * → p3 →(圆角 Q 到 BL)→ p4 左斜边 —— 整条向下挤出 band 厚度,得到一个封闭多边形。
   * 这样厚度条顶沿与顶面底沿(含两端圆角)完全共享同一组点,圆角处顶面 / 侧厚条 / 底沿
   * 连续闭合;多边形左右两端的封口竖边(p1→挤出 / p4→挤出)自然形成可见的侧 cap 体块。 */
  const { p1, p2, p3, p4, BR, BL } = slab.corners!;
  const fmt = (p: [number, number]) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  const mid = bot.slice(1, bot.length - 1); // 底边中段(p2 与 p3 之间)
  // 顶面底沿完整轮廓离散点:p1 →(圆角→BR→)p2 → 中段 → p3 →(圆角→BL→)p4
  const silTop: [number, number][] = [
    p1,
    ...qSample(p1, BR, p2, 5).slice(1),
    ...mid,
    ...qSample(p3, BL, p4, 5),
  ];
  const n = silTop.length;
  // 向下挤出:x 右移 1,y 下沉 band;右端(t=0)比左端(t=1)多 1.4 → 轻微斜投影厚度
  // (skew 从 3 收到 1.4、x 偏移从 2 收到 1:封口竖边更竖直,底沿与顶沿近乎平行,
  //  端部不再外凸出小尖角,薄带也不被斜量拉糊。)
  const ext = (p: [number, number], t: number): [number, number] => [
    p[0] + 1,
    p[1] + cfg.band + 1.4 * (1 - t),
  ];
  const silBot: [number, number][] = silTop.map((pt, i) => ext(pt, i / (n - 1)));
  // 封闭体块填充:顶沿正向 + 底沿逆向闭合
  const bandFill = poly(silTop, true) + poly([...silBot].reverse(), false) + "Z";
  // 可见轮廓:右封口竖边 → 底沿(含两端圆角的挤出)→ 左封口竖边;顶沿被顶面盖住,不重复描。
  // 封口竖边与底沿的两个拐点(silBot[0] 右、silBot[n-1] 左)各做一段 Q 小圆角,
  // 让竖边平滑过渡到底沿圆角,不再在端部留硬折/外凸小尖角。
  const lerp = (a: [number, number], b: [number, number], t: number): [number, number] =>
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const rJoin = lerp(silBot[0], silBot[1], 0.4); // 右拐点后沿底沿前进 40%
  const lJoin = lerp(silBot[n - 1], silBot[n - 2], 0.4); // 左拐点(沿底沿回退 40%)
  const lCapUp = lerp(silBot[n - 1], p4, 0.4); // 左封口竖边上 40% 处(圆角出口)
  const bandOutline =
    `M ${fmt(p1)} L ${fmt(lerp(p1, silBot[0], 0.6))} ` + // 右封口竖边(留 40% 给圆角)
    `Q ${fmt(silBot[0])} ${fmt(rJoin)} ` + // 圆滑右下拐角
    poly(silBot.slice(1, n - 1), false) + // 底沿中段
    `L ${fmt(lJoin)} ` + // 进入左拐角前
    `Q ${fmt(silBot[n - 1])} ${fmt(lCapUp)} ` + // 圆滑左下拐角,出到左封口竖边
    `L ${fmt(p4)}`; // 左封口竖边回 p4
  return (
    <g filter="url(#slabShadow)">
      {/* 厚度体块填充 + 接触阴影(薄带上接触阴影收到 0.28,避免把窄厚度涂糊) */}
      <path d={bandFill} fill="#E4E5E2" />
      <path d={bandFill} fill="url(#contactShade)" opacity={0.28} />
      {/* 体块外轮廓:左右封口竖边 + 底角圆弧,一条连续 rough 描边 → 端部不再裂开。
          disableMultiStroke 关掉草绘双描边 → 薄带上不再叠成 2–3 条平行重线。 */}
      <Sketch d={bandOutline} opts={{ roughness: 0.55, bowing: 0.4, stroke: "#9DA09A", strokeWidth: 1.05, fill: "none", seed: cfg.seed + 51, disableMultiStroke: true }} />
      {/* 顶面(rough 手绘墨线轮廓 + 实白填充):盖住厚度条顶沿,留下连续闭合的体块轮廓 */}
      <Sketch
        d={facePath}
        opts={{ roughness: 1.0, bowing: 0.9, stroke: "#76796F", strokeWidth: 1.35, fill: "#FFFFFF", fillStyle: "solid", seed: cfg.seed, preserveVertices: true }}
      />
      <path d={facePath} fill="url(#grain)" opacity={0.04} />
    </g>
  );
}

/* ======================= 主组件 ======================= */
export default function AnatomySection() {
  return (
    <div className="anatomy-home">
      {/* ---------------- §1 导航栏 ---------------- */}
      <nav className="nav">
        <Link href="/" className="brand">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M3.6 20.4 L14.6 9.4 L17.6 12.4 L6.6 23.4 Z" fill="#E8B84B" transform="translate(0,-3.2)" />
            <path d="M15 9 L19.4 4.6 a1.9 1.9 0 0 1 2.7 2.7 L17.9 11.7 Z" fill="#E8B84B" />
            <circle cx="4" cy="18.6" r="0.9" fill="#E8B84B" />
          </svg>
          SCALPEL
        </Link>
        <span className="nav-links">
          <a href="#">
            Product
            <svg className="caret" viewBox="0 0 10 6" fill="none">
              <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          </a>
          <a href="#">
            Solutions
            <svg className="caret" viewBox="0 0 10 6" fill="none">
              <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          </a>
          <a href="#">
            Resources
            <svg className="caret" viewBox="0 0 10 6" fill="none">
              <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          </a>
          <a href="#">Pricing</a>
          <a href="#">Docs</a>
        </span>
        <span className="nav-right">
          <svg className="gh" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C18 4.6 19 4.9 19 4.9c.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6 4.6-1.5 7.9-5.8 7.9-10.9C23.5 5.7 18.3.5 12 .5z" />
          </svg>
          <Link className="signin" href="/login">
            Sign in
          </Link>
          <Link className="cta" href="/login">
            Get Started
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
              <path d="M3 8h9M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        </span>
      </nav>

      {/* ---------------- §2 + §3 主体两栏 ---------------- */}
      <section className="section">
        <div className="stage">
          <div className="col-left">
            <span className="eyebrow">Precise by design</span>
            <h1 className="headline">
              CODE
              <br />
              DISSECTED.
              <br />
              MEANING
              <br />
              REVEALED.
            </h1>
            <p className="lede">
              Scalpel slices through source to expose the structure beneath&mdash;syntax,
              relationships, and dataflow&mdash;so you can reason with complete clarity.
            </p>
          </div>

          <div className="diagram">
            <div className="tilt">
              <svg
                className="diagram-svg"
                viewBox="490 100 1010 700"
                role="img"
                aria-label="Code dissected into AST, call graph and dataflow layers"
              >
                <defs>
                  <marker id="aTeal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.2" markerHeight="6.2" orient="auto-start-reverse">
                    <path d="M0,0 L9,5 L0,10 z" fill="#12B886" />
                  </marker>
                  <marker id="aGray" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M0,0 L9,5 L0,10 z" fill="#7C8088" />
                  </marker>
                  <linearGradient id="bandGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#ECEDEA" />
                    <stop offset="1" stopColor="#DBDDDA" />
                  </linearGradient>
                  <linearGradient id="contactShade" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="rgba(20,20,20,0.22)" />
                    <stop offset="0.6" stopColor="rgba(20,20,20,0.05)" />
                    <stop offset="1" stopColor="rgba(20,20,20,0)" />
                  </linearGradient>
                  <filter id="grain" x="0" y="0" width="100%" height="100%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={3} stitchTiles="stitch" result="n" />
                    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.55  0 0 0 0 0.55  0 0 0 0.9 0" />
                  </filter>
                  <filter id="grainCoarse" x="0" y="0" width="100%" height="100%">
                    <feTurbulence type="turbulence" baseFrequency="0.65 1.3" numOctaves={3} stitchTiles="stitch" result="n" />
                    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.4  0 0 0 0 0.4  0 0 0 0 0.4  0 0 0 0.85 -0.32" />
                  </filter>
                  <filter id="slabShadow" x="-12%" y="-15%" width="124%" height="165%">
                    <feDropShadow dx="0" dy="7" stdDeviation="6" floodColor="#141414" floodOpacity="0.05" />
                    <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor="#141414" floodOpacity="0.11" />
                  </filter>
                  <filter id="laserGlow" x="-5%" y="-400%" width="110%" height="900%">
                    <feGaussianBlur stdDeviation="1.5" />
                  </filter>
                  {/* 手绘质感:对连贯描边做极轻位移,给铅笔/钢笔的有机起伏,
                      不破坏「单条连贯线」(替代旧 rough.js 的多描边断线感)。 */}
                  <filter id="pencil" x="-20%" y="-20%" width="140%" height="140%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.013 0.017" numOctaves={2} seed={7} result="n" />
                    <feDisplacementMap in="SourceGraphic" in2="n" scale={1.7} xChannelSelector="R" yChannelSelector="G" />
                  </filter>
                  {/* 小元件(节点框/细连线)专用:位移更小,描边更清爽,不发毛 */}
                  <filter id="pencilFine" x="-15%" y="-15%" width="130%" height="130%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.02 0.025" numOctaves={2} seed={5} result="n" />
                    <feDisplacementMap in="SourceGraphic" in2="n" scale={0.8} xChannelSelector="R" yChannelSelector="G" />
                  </filter>
                  {/* AST 用更小的箭头(秀气,入子框顶) */}
                  <marker id="aGraySm" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                    <path d="M0,1 L8.5,5 L0,9 z" fill="#8A8E94" />
                  </marker>
                  <linearGradient id="laserFade" x1="510" y1="0" x2="1500" y2="0" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#FF2A2A" />
                    <stop offset="0.5" stopColor="#FF2A2A" />
                    <stop offset="1" stopColor="#FF2A2A" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* 四层:每层=切片+内容+右标签整组,自下而上绘制(上片压下片);
                    下两层整体上移收紧层距(收层距)。 */}
                {/* 自下而上绘制(后画盖先画)= z 序 源码>AST>CALL>DATA,
                    上片底沿压住下片顶部空白,形成一摞叠压 */}
                <g>
                  <SlabFace cfg={SLABS.data} />
                  <Dataflow />
                  <LayerLabel cy={714} title="DATAFLOW" sub="VALUE FLOW" x={1378} />
                </g>
                <g>
                  <SlabFace cfg={SLABS.call} />
                  <CallGraph />
                  <LayerLabel cy={594} title="CALL GRAPH" sub="RELATIONSHIPS" x={1378} />
                </g>
                <g>
                  <SlabFace cfg={SLABS.ast} />
                  <AstTree />
                  <LayerLabel cy={420} title="AST" sub="SYNTAX TREE" x={1378} />
                </g>
                <SlabFace cfg={SLABS.source} grain />
                {/* 源码文字随源码块斜:skewX 让字竖向笔画与左斜边(slant 0.30)平行 */}
                <g transform="translate(770 215) skewX(-16.7) translate(-770 -215)">
                  <SourceCode />
                </g>

                {/* 红色激光切线(在源码切面下方横贯) */}
                <g>
                  <rect x={510} y={335.2} width={990} height={1.4} fill="url(#laserFade)" opacity={0.42} filter="url(#laserGlow)" />
                  <rect x={510} y={335.4} width={990} height={1.1} fill="url(#laserFade)" />
                  {/* 星芒爆点 */}
                  <g transform="translate(510,336)">
                    <circle r={11} fill="#FF2A2A" opacity={0.16} />
                    <path d="M0 -11 L1.6 -1.6 L11 0 L1.6 1.6 L0 11 L-1.6 1.6 L-11 0 L-1.6 -1.6 Z" fill="#FF2A2A" />
                    <path d="M0 -5 L0.9 -0.9 L5 0 L0.9 0.9 L0 5 L-0.9 0.9 L-5 0 L-0.9 -0.9 Z" fill="#fff" opacity={0.9} />
                  </g>
                </g>
              </svg>
            </div>
            {/* 激光线出右视口的延伸(屏幕空间,贴 tilt 后的切面线高度) */}
            <div className="laser-bleed" />
          </div>
        </div>
      </section>

      {/* ---------------- §4 三张能力卡 ---------------- */}
      <section className="cards">
        <div className="cards-inner">
          <div className="card">
            <div className="ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="12" cy="3.6" r="2.1" />
                <circle cx="3.8" cy="12" r="2.1" />
                <circle cx="20.2" cy="12" r="2.1" />
                <circle cx="12" cy="20.4" r="2.1" />
                <path d="M10.6 5.1 5.2 10.5M13.4 5.1l5.4 5.4M5.2 13.5 10.6 18.9M18.8 13.5 13.4 18.9" />
              </svg>
            </div>
            <div>
              <h3>Understand</h3>
              <p className="sub">graph, auto docs and diagrams</p>
              <p className="desc">
                Explore the structure and behavior of your codebase with precise, interactive
                visualizations.
              </p>
            </div>
          </div>
          <div className="card">
            <div className="ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M12 2.4l8 2.9v6.1c0 5-3.4 8-8 9.6-4.6-1.6-8-4.6-8-9.6V5.3z" />
                <path d="M8.4 12l2.6 2.6 4.6-5.1" />
              </svg>
            </div>
            <div>
              <h3>Evaluate</h3>
              <p className="sub">architecture review and risk</p>
              <p className="desc">
                Surface structural issues, coupling, and complexity hotspots before they become
                costly.
              </p>
            </div>
          </div>
          <div className="card">
            <div className="ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M12 2.4l8.5 4.8v9.6L12 21.6 3.5 16.8V7.2z" />
                <path d="M3.5 7.2 12 12l8.5-4.8M12 12v9.6" />
              </svg>
            </div>
            <div>
              <h3>Generate</h3>
              <p className="sub">paradigm-guided scaffolding</p>
              <p className="desc">
                Produce consistent, idiomatic code scaffolded from proven architectural patterns.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
