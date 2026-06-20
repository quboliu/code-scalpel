# 交付总结

本切片完成桌面 Cards active-view 合同基础改造：

- `CardsNavigationContext` 增加 `graphViewMode`，history 从 `string[]` node id 栈升级为完整 context 栈。
- `useCardsNavigation` 支持 source-aware history back/jump，恢复历史时同步恢复 `structural | domain | knowledge` 图源。
- view mode 切换采用 UA 式清理：切换 source 时清空当前 selection；进入非 structural source 时同时清空 layer/package drill 上下文，避免 Header、Sidebar 和详情面板继续解释上一张图。
- `CardsGraphView` 只在 structural mode 向 Sidebar 传 structural selection；Knowledge mode 点击节点展示 KnowledgeInfoPanel，不再泄漏 structural NodeIdentity。
- 更新 navigation history 和 Cards parity smoke 测试，明确 Knowledge mode 的详情语义。

验证已完成：focused navigation test 通过，关联 Cards 测试组通过，`npm run build` 通过。移动端不在本切片范围内。
