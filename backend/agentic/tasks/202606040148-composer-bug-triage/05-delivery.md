# Composer Bug 梳理交付

本任务目标是根据 handoff 与最新两张截图，整理当前需要处理的任务与 bug，不直接修改业务代码。结论：当前可拆为三个明确任务，其中前两个是 Composer 前端 bug，第三个是 handoff 中已标注的后端收口遗留。

## 任务清单

1. 修复 Composer 建议弹层透明/层级问题
   - 现象：输入 `/` 或 `@` 后，建议弹层下方的 Cody 欢迎文案透出，与候选项文字重叠，导致 `/architecture_analyzer`、`/architecture_review`、`@` codeset 列表等内容不可读。
   - 影响范围：Composer 的 `/` 能力调用面板与 `@` 资源引用面板。
   - 验收标准：在真实前端页面输入 `/` 与 `@` 时，弹层背景为实底或正确遮罩，候选项文字不与聊天内容重叠；需用 frontend-verify 截图与 DOM 几何验证。
   - 建议优先级：P0，因为直接影响基础输入体验。

2. 修复 `@` 资源可见性问题
   - 现象：`http://192.168.67.3:3000/diagram-sets` 与 `http://192.168.67.3:3000/doc-collections` 中存在的多项资源，在 Composer 的 `@` 面板中无法检索或选择。
   - 影响范围：Composer resource mention、资源搜索 API、资源类型聚合、权限/owner 可见性过滤。
   - 初步排查方向：确认 `@` 面板是否只查 codesets，是否漏查 diagram sets/doc collections；确认后端 resource endpoint 的类型过滤、分页、权限过滤和 owner/team scope；确认前端搜索关键词、namespace/type 映射与数据归一化。
   - 验收标准：真实登录态下，`diagram-sets` 与 `doc-collections` 页面可见资源，也能在 `@` 面板中按名称检索并插入；需覆盖至少 codeset、diagram set、doc collection 三类资源。
   - 建议优先级：P0，因为破坏 ADR 0015 的核心能力「`@` 引资源」。

3. 清理 `advisor_conversations` 头表 dual-write/fallback
   - 来源：handoff 明确说明这是唯一剩余收口项，按设计推迟，不是遗漏。
   - 当前状态：会话头已收口到统一 `Conversation`，旧 `advisor_conversations` 仍保留 dual-write 作为回滚安全网；`advisor.go:Chat` 仍写 `AdvisorConversation`，`GetConversation` 仍有头 fallback。
   - 建议做法：另起独立小任务，套已完成的 `advisor_messages` drop 模式：coverage 校验、幂等 `DROP TABLE IF EXISTS` bootstrap、去 AutoMigrate、删除 dual-write/fallback、构建与 live 验证。
   - 建议优先级：P2，非紧急，建议等前两个用户可见 bug 修完后处理。

## 闭环结论

当前最应该先做的是两个 Composer 问题：先修弹层可读性，再修 `@` 资源可见性。两者都需要真实前端症状级验证，不能只以 build 或接口 200 作为完成证据。`advisor_conversations` drop 是独立后端清理任务，可排在后面。
