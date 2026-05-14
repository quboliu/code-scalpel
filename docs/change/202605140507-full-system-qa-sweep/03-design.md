# 03 方案设计 · 修复方案

## 文档信息

- Task ID: 202605140507-full-system-qa-sweep
- 日期: 2026-05-14

## 1. Bug-1 `shortenLabel` 修复

### 方案
让实现与测试约定一致：输出恒 ≤ 20 字符。
- 纯名分支：`label.slice(0, 17) + '...'` → 恒 = 20。
- 点分名分支：`'...' + parts[last].slice(0, 17)` → 恒 ≤ 20。

### 取舍
也可以改测试去迁就实现（接受 25），但 20 是更合理的标签长度上限（图谱节点标签不宜过长），
且两个分支统一到 ≤ 20 更自洽。选择改实现。

### 变更点
`web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/types.ts` — `shortenLabel` 两处 slice 长度。

## 2. Bug-2 `.next` 缓存损坏

### 方案
非源码问题，无代码改动。处理动作：`rm -rf .next` + 重启 dev server（已执行）。
在 04 验证文档与运维提示中记录："dev 期间出现 `Cannot find module ... vendor-chunks` →
删 `.next` 重启"。

### 取舍
不值得为 dev-only 的缓存问题加代码层规避。生产构建（`npm run build`）不受影响。

## 3. Bug-3 zoom-debug 探针清理

### 方案
移除 `GraphRenderer.tsx` 中所有 `[zoom-debug]` 临时探针：
- `toG6Nodes` 里的 BAD COORDS / coords OK 统计块
- `zoomTo` handle 里的 `zoomTo() called` 日志
- `renderData` 里的 zoom before/after 日志、fitView ok/THREW 日志
- init effect 里的 graph created / DOM wheel 监听 / G6 wheel / debug aftertransform 块

保留功能性逻辑：
- `graph.on('aftertransform', () => emitViewport())` —— 真实视口同步（缩放控件 + LOD 依赖）
- 首屏 `fitView()` once + `hasFittedRef`
- `renderData` catch 的 `console.error('[kg-graph] renderData failed')` —— 真实错误日志，保留

### 变更点
`web/app/src/components/kg-graph/GraphRenderer.tsx` — 删除约 50 行探针代码。

## 4. 兼容性 / 回滚

- 三处改动均为前端、低风险、无接口/DB/配置变更。
- 回滚：`git revert` 本次 commit 即可。

## 5. 验证方案

- `npx tsc --noEmit` Exit 0
- `npx vitest run` 全量 48/48（含修复后的 shortenLabel）
- CDP 图谱交互探针 0 issue（确认探针清理未破坏功能）
- 详见 04。
