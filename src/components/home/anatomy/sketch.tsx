import React from "react";

/* 连贯单线渲染。
 * 旧版走 rough.js,把每条边描成多条抖动子笔画 → 看起来「断线/毛糙」。
 * 新版直接把几何 path 渲染成一条连续 <path>,再套 #pencil 位移滤镜
 * (feTurbulence + feDisplacementMap)给一点手绘(铅笔/钢笔)的有机起伏,
 * 但全程是单条连贯线,不再有草绘双描边。
 * roughness / bowing / seed / fillStyle / preserveVertices 等旧 rough 选项
 * 仍可传入但会被忽略(保留签名,免得各调用点改类型)。 */

type Opts = {
  stroke?: string;
  strokeWidth?: number;
  fill?: string;
  strokeLineDash?: number[];
  // 旧 rough.js 选项(roughness/bowing/seed 等)仍可传入但被忽略,索引签名兜底。
  [key: string]: unknown;
};

/* 圆角矩形 path */
export function roundRectD(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): string {
  const rr = Math.min(r, w / 2, h / 2);
  return [
    `M ${x + rr} ${y}`,
    `H ${x + w - rr}`,
    `A ${rr} ${rr} 0 0 1 ${x + w} ${y + rr}`,
    `V ${y + h - rr}`,
    `A ${rr} ${rr} 0 0 1 ${x + w - rr} ${y + h}`,
    `H ${x + rr}`,
    `A ${rr} ${rr} 0 0 1 ${x} ${y + h - rr}`,
    `V ${y + rr}`,
    `A ${rr} ${rr} 0 0 1 ${x + rr} ${y}`,
    "Z",
  ].join(" ");
}

/* 单条连贯描边(手绘质感来自位移滤镜,非多描边)。
 * filterId 默认 #pencil(板子大边缘,起伏明显);小元件可传 #pencilFine 更清爽。 */
export function Sketch({
  d,
  opts,
  filterId = "pencil",
}: {
  d: string;
  opts: Opts;
  filterId?: string;
}) {
  const stroke: string = opts.stroke ?? "#6B6D67";
  const strokeWidth: number = opts.strokeWidth ?? 1.2;
  const fill: string =
    opts.fill && opts.fill !== "none" ? opts.fill : "none";
  const dash: string | undefined = opts.strokeLineDash
    ? (opts.strokeLineDash as number[]).join(" ")
    : undefined;
  return (
    <path
      d={d}
      stroke={stroke}
      strokeWidth={strokeWidth}
      fill={fill}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={dash}
      filter={`url(#${filterId})`}
    />
  );
}

/* 手绘圆角矩形(白底 + 连贯描边) */
export function SketchRect({
  x,
  y,
  w,
  h,
  r = 6,
  stroke = "#B7BAB4",
  strokeWidth = 1.1,
  fill = "#FFFFFF",
  dashed = false,
  filterId = "pencilFine",
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
  stroke?: string;
  strokeWidth?: number;
  fill?: string;
  dashed?: boolean;
  filterId?: string;
  seed?: number;
  roughness?: number;
}) {
  return (
    <Sketch
      filterId={filterId}
      d={roundRectD(x, y, w, h, r)}
      opts={{
        stroke,
        strokeWidth,
        fill,
        strokeLineDash: dashed ? [5, 4] : undefined,
      }}
    />
  );
}

/* 手绘连线/路径(无填充,单条连贯线) */
export function SketchLine({
  d,
  stroke = "#9CA3AF",
  strokeWidth = 1.4,
  dashed = false,
}: {
  d: string;
  stroke?: string;
  strokeWidth?: number;
  dashed?: boolean;
  seed?: number;
  roughness?: number;
}) {
  return (
    <Sketch
      d={d}
      opts={{
        stroke,
        strokeWidth,
        fill: "none",
        strokeLineDash: dashed ? [5, 4] : undefined,
      }}
    />
  );
}
