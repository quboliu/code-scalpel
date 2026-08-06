# 05 交付总结

## 文档信息

- Task ID: 202606040225-composer-diagram-preview-bugfix
- 需求标题: 修复 Composer `@` 浏览图集时预览破图
- 日期: 2026-06-04
- 负责人: Codex

## 1. 交付内容

已修复 Cody Composer `@` → Browse all → Diagram set 右侧预览破图问题。

变更内容：

- `BrowseModal` 对 `diagram_set` 且 engine/source 可渲染时，优先使用 `GraphRenderer` 静态渲染图源码。
- 对 GraphRenderer 支持的 `mermaid`、`graphviz`、`d2`、`plantuml` 不再请求候选里可能缺失/过期的 thumbnail。
- 源码 `<pre>` 继续保留，作为可读兜底。
- 新增 `composer-browse-modal.test.tsx`，锁定“有 stale thumbnail 但有 diagram source 时不渲染 `<img>`，而渲染 GraphRenderer”的行为。
- 新增任务内真实页面复现脚本 `diagram-preview-repro.cjs`。

## 2. 根因结论

实证显示修复前 `未命名图` 候选返回了 thumbnail path，且 thumbnail status 为 ready，但真实请求：

- 前端路径 `http://192.168.67.3:3000/diagrams/.../thumbnail?...` 返回 404。
- API 路径 `http://192.168.67.3:8080/api/v1/diagrams/.../thumbnail?...` 也返回 404。

BrowseModal 修复前无条件渲染 `<img>`，导致浏览器破图和 console 404。前端候选已内联 source，因此本次用源码即时渲染绕开缺失 thumbnail，并保留源码兜底。

## 3. 验证结果

已通过：

- `npm test -- --run src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts`
- `npm run build`
- `git diff --check`
- `docker compose -f deployments/docker-compose.yml build frontend`
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`
- 真实页面回归脚本：修复后 `images=[]`、`brokenImages=[]`、无 thumbnail 请求、`CONSOLE_ERRORS=0`
- 截图 `/tmp/composer-diagram-preview-after.png`：右侧显示即时渲染图和源码块，无破图。

## 4. 风险与后续建议

- 本次修的是 Composer BrowseModal 的用户症状路径；底层 thumbnail 对象缺失/状态不一致仍可作为独立数据修复任务处理。
- 如果后续希望统一所有图集缩略图策略，可审查 `thumbnail_status=ready` 但 proxy 404 的数据一致性，并补后端自愈或重渲染机制。

## 5. 闭环结论

任务已闭环。用户截图中的破图在真实页面复现后已修复并重新部署，浏览器可直接测试。
