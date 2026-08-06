# 交付总结：UA Cards Path / Focus source-aware parity

## 变更说明

本任务已完成 Cards PathFinder 的 source-aware parity 切片：

- `PathFinderResult` 现在携带 `source` / `mode`，结果明确绑定 `structural`、`domain` 或 `knowledge`。
- PathFinder source 节点选项保留 `sourceNodeId`，并通过 `resolveSelectedPathNodeId` 按当前 active source 解析 selected start node；无法唯一映射时 fail-closed 返回 `null`。
- `useCardsPathFinder(activeSource)` 只暴露当前 source 的 result/highlight ids，source mismatch 会清理旧结果。
- `CardsPathFinderModal` 计算结果时写入当前 source，点击路径步骤时回传 `{ source, nodeId }`。
- `CardsGraphView` 只做最小接线：传 active source 给 hook，使用 source-aware selected node，并通过 pending reveal 在 active view 切换后再 focus/reveal 对应节点。
- 补充 focused tests 覆盖三类 source path result、source mismatch 清理、selected source 解析和 reveal callback。

## 验证结果

- `npx vitest run src/__tests__/codesets/ua-cards-pathfinder-feature.test.ts src/__tests__/codesets/ua-cards-pathfinder-source-aware.test.tsx`：通过，2 个文件 / 13 个测试。
- `npm run build`：通过；存在既有 ESLint warnings，不影响 build。

## 闭环结论

任务已闭环。代码改动仅在指定 worktree 内完成，未 push、未部署、未跑 compose。移动端未处理，符合用户明确约束。
