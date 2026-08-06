# 05 交付总结

本切片补齐桌面 Cards native domain 详情信息框：

- 新增 `CardsDomainInfoPanel`，展示 domain / flow / step 的摘要、指标、关系、metadata 与 source。
- 新增 `cardsDomainInfo.ts`，把 `CardsDomainGraph` 转成 panel 所需 view model。
- `CardsDomainNodeData` 增加可选 `metadata` 与 `source` 字段，native adapter 保留 UA `domainMeta`、`filePath`、`lineRange`、tags 等信息。
- `CardsGraphView` 最小接入 `domainSelection`，`CardsSidebar` 在 info tab 中优先渲染 domain panel。
- Knowledge relation reveal 改用专用 `onKnowledgeReveal` 回调，避免关系点击误走 structural reveal。
- 新增 `ua-cards-domain-info-panel.test.tsx` 覆盖 domain panel、source 清洗、relation reveal 与 knowledge reveal 接线。

验证已完成：focused tests 与关联 panel tests 通过，`git diff --check` 通过。移动端、部署与 compose 不在本切片范围。

