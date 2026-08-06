# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
|---|---|---|---|
| 1 | `readlink -f agentic/references/understand-anything/` | 确认 UA 参考源码真实路径 | `/home/quboliu/WorkSpace/Test/Understand-Anything` |
| 2 | `find ... -name "CardsKnowledgeInfoPanel.tsx"` | 定位目标组件 | 找到 `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsKnowledgeInfoPanel.tsx` |
| 3 | `Read NodeInfo.tsx offset=110 limit=50` | 阅读 UA content preview 参考实现（第 123–133 行） | 成功 |
| 4 | `Read LayerLegend.tsx` | 阅读 UA LayerLegend 实现 | 成功 |
| 5 | `Read CardsKnowledgeInfoPanel.tsx` | 阅读我们侧知识面板实现 | 成功 |
| 6 | `Read CardsLayerLegend.tsx` | 阅读我们侧图层图例实现 | 成功 |
| 7 | `Read cards.module.css offset=4795 limit=60` | 确认 knowledgeExcerpt/panelBody 等既有样式位置 | 成功 |
| 8 | `Read locales.ts offset=787 limit=70` | 确认英文 knowledgePanel 结构 | 成功 |
| 9 | `npm install --prefer-offline` | 安装 node_modules（worktree 首次） | 成功 |
| 10 | Edit `locales.ts` | 新增 zh/en 的 `contentPreview`、`showMore`、`showLess` 键 | 成功 |
| 11 | Edit `CardsKnowledgeInfoPanel.tsx` | 新增 `useState`、`content` 提取、content preview JSX 块 | 成功 |
| 12 | Edit `CardsLayerLegend.tsx` | 移除 `slice(0, 3)`、`hiddenLayerCount`、"+N more" span | 成功 |
| 13 | Edit `cards.module.css` | 新增 `.knowledgeContentPreview` / `.knowledgeContentPreviewText` / `.knowledgeContentEllipsis` / `.knowledgeContentToggle` | 成功 |
| 14 | Edit `ua-cards-layer-legend.test.tsx` | 更新旧 "compact" 测试，新增 "all layers / 6 layers" 测试 | 成功 |
| 15 | Edit `ua-cards-knowledge-info-panel.test.tsx` | 新增 4 项 M2 content preview 测试 | 成功 |
| 16 | `npm test -- ua-cards-knowledge-info-panel.test.tsx ua-cards-layer-legend.test.tsx` | 跑目标测试 | 12/12 通过 |
| 17 | `npm run build` | 全量 Next.js 构建验证 | 通过，无报错 |
| 18 | `git -C <worktree> commit` | 提交本次改动 | 见 commit hash |
