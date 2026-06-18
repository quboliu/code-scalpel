# 交付总结

本任务已闭环完成。

## 需求分析摘要

UA 插件原生包含 explain-builder 能力，可围绕文件或函数生成 Deep Dive 上下文。Cards 视图已有信息面板和一跳关系展示，但缺少一键复制结构化解释上下文的入口。

## 现状分析摘要

Cards 前端模型已有 `CardsGraphModel`、`CardsSelection`、`CardsRelation`、`nodeToSelection` 和子节点结构，可在前端纯函数中复用现有关系口径生成 prompt，无需新增后端 API。

## 设计方案摘要

新增前端纯函数 `buildCardsExplainPrompt`，按 UA explain-builder 的思路收集目标节点、内部组件、一跳关联组件、关系路径和解释要求。InfoPanel 的身份卡新增一个 clipboard 图标按钮，点击后复制 prompt，并通过按钮状态反馈成功或失败。

## 实施内容

- 新增 `cardsExplainContext.ts`，生成 package / file / symbol / layer 的 Markdown explain prompt。
- 新增 `cardsClipboard.ts`，封装剪贴板复制与 fallback。
- `CardsSelectionInfoPanel` 的 `NodeIdentityCard` 增加复制解释上下文按钮。
- `cards.module.css` 增加身份卡动作区和复制按钮样式，避免标题行挤压。
- `locales.ts` 增加中英文 explain context 文案。
- 新增 `ua-cards-explain-context.test.ts` 覆盖核心 prompt。

## 验证结果

- 相关 Vitest：通过，2 个测试文件、5 个测试通过。
- TypeScript：通过。
- Next build：通过，只有既有 lint warning。
- 3000 前端：已重新构建部署。
- 真实浏览器验证：搜索选中 `Runtime api` 后复制 explain prompt 成功，复制内容包含深度解释、关系路径、解释要求，console error 为 0。

## 闭环结论

Cards 信息面板现在具备 UA 风格的 explain context 复制能力，选中节点后可以把当前节点、内部组件、一跳关系和解释指令打包给后续大模型使用。

## 后续事项

本轮部署再次证实源码变更后 `docker compose up --build frontend` 会重跑 `npm ci`，且耗时约 157 秒。该问题需要作为独立构建缓存任务继续诊断和修复。
