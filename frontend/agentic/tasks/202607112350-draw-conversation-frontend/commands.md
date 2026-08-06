# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Read/grep（AiPanel.tsx、drawAgent.ts、_client.ts、BFF route、f-annotation-ui.spec、driver.ts、COVERAGE.md） | 现状取证：convId 丢失点、fetchCsApi 契约、BFF GET/DELETE 透传、UI 测试驱动模式 | 成功 |
| 2 | Write src/lib/studio/drawConversations.ts | list/get/delete 客户端 + 回放投影（tool 折叠/内部轮次剥离/脏行防御） | 成功 |
| 3 | Edit AiPanel.tsx ×8 | 恢复 effect（保 D-1/D-6 abort 语义）、lastConvByNode 缓存、/clear 归档语义、会话切换器 UI（data-testid 齐全） | 成功 |
| 4 | Write drawConversations.test.ts + npx vitest | 投影规则单测 4 条 | 4/4 绿 |
| 5 | npm run check | lint+typecheck+单测 | 645/645 绿 |
| 6 | Edit COVERAGE.md + Write n-conversation.spec.ts | N 组登记（N-1 API 钉子 + N-2/3/4 UI 串联）先登记后实现 | 成功 |
| 7 | docker compose build/up（前端） | 部署新镜像 | 成功 |
| 8 | npx playwright test n-conversation + d-pipeline | ST 验收 | 首轮 N-1 红（**抓获真缺陷：draw 面会话头从未回填标题**），N-2/3/4 UI 串联绿、D 组回归绿 |
| 9 | 后端修复（engine.go TitleHint + UpsertConversationHead 镜像 Cody）+ 重建部署 + N-1 重跑 | 缺陷根治（BE 侧） | 见 04-verification |
| 10 | npm run test:st:smoke | 冒烟门禁 | 见 04-verification |
