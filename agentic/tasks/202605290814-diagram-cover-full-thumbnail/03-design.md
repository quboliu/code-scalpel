# 03 方案设计 — 封面 cover→contain 完整缩略

## 候选方案

### 方案 A（采用）：两条路径都改为 contain 逻辑
- 路径 1 img：`object-cover` → `object-contain`
- 路径 2 GraphRenderer：去掉 `scale-[0.55]` + `h-[182%] w-[182%]` 填充裁切 hack，
  让 GraphRenderer 直接 `h-full w-full` 在框内 contain 居中显示
- 优点：最小改动，单文件；复用 GraphRenderer 既有 contain 能力；各引擎统一
- 缺点：非 16:9 的图会有留白（letterbox）——但这正是「完整呈现整张图」的预期

### 方案 B（不采用）：后端渲染时强制 SVG viewBox + padding
- 改后端 thumbnail 渲染管线，跨 4 个引擎服务，成本高、范围大、与需求不符

## 最终方案：A

## 变更点（唯一文件 DiagramCard.tsx）

1. **路径 1（img，约 line 180）**
   - `object-cover` → `object-contain`
   - hover 的 `group-hover:scale-105` 可保留（contain 下放大仍居中，不裁切框外因 overflow-hidden）；
     若放大后边缘被切影响观感，改为更克制的 hover（如轻微 opacity/不缩放），由实施者按实际渲染判断。
   - 建议给 img 容器/img 一个浅色背景（如 `bg-white` 或跟随站点浅色），让留白区域干净。

2. **路径 2（GraphRenderer，约 line 184-192）**
   - 移除 `origin-top-left scale-[0.55]` 包裹层与 `h-[182%] w-[182%]`
   - 直接：
     ```
     <div className="pointer-events-none h-full w-full overflow-hidden bg-gray-50/70 dark:bg-zinc-900/60">
       <GraphRenderer engine={...} source={...} interactionMode="static"
         className="h-full w-full border-0 rounded-none bg-transparent" />
     </div>
     ```
   - 依赖 GraphRenderer 内部 `flex items-center justify-center [&>svg]:max-w-full [&>svg]:h-auto` 实现 contain。
   - 实施者需实际看渲染：若 GraphRenderer 的 `p-4` padding 在小卡里太挤，可酌情调整，但不破坏 contain。

## 兼容性

- 仅视觉变化，无接口/数据/类型改动
- workbench/draw 图库共用此卡片，一并受益；需确认其卡片视觉不退化

## 回滚

- 单文件 git revert 即可

## 验证方案（见 04）

1. worktree 内 `npm run build` / `lint` / `typecheck`（**不跑 docker**）确认编译通过
2. 视觉验证（症状级）：部署后在 `/diagram-sets` 实际查看各引擎封面是否完整 fit、无裁切
   —— 部署与浏览器验收由主 agent / 用户在主仓侧进行，不在 worktree 内动 live stack
