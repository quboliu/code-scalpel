# 交付总结

本切片已完成 Cards package detail 的 UA 风格缩放自动展开。

## 变更内容

- 新增 `shouldAutoExpandFilesOnZoom`，把缩放展开策略收敛成可测试纯函数。
- `useCardsNavigation` 新增 `expandFilesForPackage`，用于批量展开当前 package 中的文件。
- `CardsGraphCanvas` 上报 React Flow `onMoveStart` / `onMove`。
- `CardsGraphView` 只在真实用户手势、active package、zoom-in 超过阈值且存在未展开文件时自动展开；程序化 fitView、overview / layer 视图、pan、zoom-out 不触发。
- 增加 `ua-cards-zoom-expand.test.ts` 覆盖判定逻辑。

## 闭环结论

已构建、部署到 3000，并通过真实浏览器验证。进入 `pkg/exporter` 后，放大前只有文件节点；用户放大触发展开后，符号节点出现并保持，关系数同步增加，console error 为 0。
