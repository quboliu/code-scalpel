# 05 交付总结

## 文档信息

- Task ID: 202606040153-composer-mention-bugfix
- 需求标题: 修复 Composer 建议弹层与 `@` 资源可见性问题
- 日期: 2026-06-04
- 负责人: Codex

## 1. 交付内容

本任务已完成 Cody/Composer 两类 P0 问题的最小闭环修复。

前端变更：

- 在 Tailwind theme 中注册 `popover`/`popover-foreground`，使 `bg-popover` 和 `text-popover-foreground` 生成有效 CSS。
- 给共享 `MentionPopover` 增加 `z-50`，保持实体背景和内部滚动。
- 将 `useCandidates` 的候选合并从按 registry 顺序 `flat().slice(0, 24)` 改为按 kind round-robin 合并，避免后置资源类型被前置类型挤掉。
- Cody registry 中 `diagram_set` 同时拉自有图集与平台 builtin 图集，且不包含他人 public/published 图集。
- Cody registry 新增 Space markdown `file` kind，来源为 `/space/my-files?kinds=markdown`。
- Cody 默认引用 label 回填也支持 builtin 图集与 file。

后端变更：

- `pkg/agent` reference resolver 支持平台 builtin diagram set 水合。
- `writing_paradigm` 按前端实际传入的 `document_template_versions.id` 水合正文，同时保留历史 template id fallback。
- 新增 `file` kind 水合，仅允许当前用户拥有的 Space markdown file，读取当前 revision 正文。

测试与诊断资产：

- 新增 `web/app/src/__tests__/components/composer-candidates.test.ts`，锁定候选 round-robin 策略。
- 扩展 `pkg/agent/references_test.go`，覆盖 builtin diagram、writing paradigm version、Space markdown file。
- 新增任务内诊断脚本 `composer-live-repro.cjs`，用于真实页面症状级复现和回归。

## 2. 验证结果

已执行并通过：

- 前端单测：`npm test -- --run src/__tests__/components/composer-candidates.test.ts`。
- 后端回归测试：`/usr/local/go/bin/go test ./pkg/agent -run 'TestResolveReferenceContext|TestLoadCommandSkillPrompt|TestComposeAskQuery'`。
- 本地前端生产构建：`npm run build`。
- Docker 镜像构建：`docker compose -f deployments/docker-compose.yml build server frontend`。
- 部署：`docker compose -f deployments/docker-compose.yml up -d --no-deps server frontend`。
- 服务健康：frontend HTTP 200，server `/health` HTTP 200，server container healthy。
- 真实页面回归：`CONSOLE_ERRORS=0`；`/` 与 `@` 弹层 computed `backgroundColor=rgb(255, 255, 255)`、`zIndex=50`；截图确认不再透底；`@发布验证` 命中 `File`；`@基础流程（D2）` 命中 builtin `Diagram set`。

## 3. 风险与剩余事项

- 本任务只修 Cody 的用户症状路径；drawchat 仍有独立 reference resolver，本次未扩大改动面。
- `file` kind 当前只收 Space markdown file，不收代码仓库源文件树中的任意文件；这是按用户提到的 `/doc-collections`/Space 汇聚证据收窄后的选择。
- `advisor_conversations` 头表清理仍是独立后续任务，未在本任务处理。

## 4. 闭环结论

任务已闭环。用户截图中的弹层透明/透底问题已通过真实 DOM/CSS 与截图验证修复；用户反馈的 `@` 资源不可见问题已按证据修复为自有资源 + 平台 builtin 图集 + Space markdown file 可见，并通过真实页面搜索验证。
