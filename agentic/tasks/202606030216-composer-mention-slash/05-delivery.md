# 05 交付总结与闭环

task: 202606030216-composer-mention-slash

## 变更说明

把 SiYuan 启发的「对话框里 `@` 引资源、`/` 调能力」落成全站聊天 composer 的一等能力（设计见 ADR 0015）。本任务交付**切片 1（draw）= 参考实现**，并铺好冻结契约供后续切片复用。

### 设计阶段（commit e443507）
- ADR 0015（11 项决策 + 被拒方案）、CONTEXT.md「对话 Composer（@ 引用 / 命令）」一簇、任务 01/02/03（含冻结的前后端集成契约）。

### 实施（并行 worktree subagent，主控 review + merge）
- **前端（Track A，merge 4b51283）**：新增 `web/app/src/components/composer/`（`Composer` 核心 + 注入式 `ComposerRegistry` + `MentionPopover` 两级选择器 + `ReferenceTray` 托盘 chip + `CommandChip` 模式 chip + `BrowseModal` 壳 + `useCandidates`）；draw `AIChat` 接入 `drawRegistry`（codeset/diagram_set/diagram_paradigm + 内置命令 + draw skill 查询）；`doSubmit`/`send` 由裸 token 迁到结构化 `references[]`/`command`；i18n en+zh。`MentionInput` 暂留待删。
- **后端（Track B，merge 83c8ac8）**：`drawchat.Request` 加 `references[]`/`command`；`resolveReferences` 按 kind 分类水合（owner 严校坐实 Fork-first / 小资源 6000·16000 字符限额 inline / codeset 只注 project id 句柄）；保留旧 token 正则兜底；`command.skill_slug` 载 skill prompt arm-the-turn；`/projects`、`/doc-creation/templates`、`/diagram-paradigms` 补 `q`；新增扁平 owner-scoped `GET /documents?q=`；`/agent/skills` 补 `target_type`/`engine`/`scope` 过滤。

## 闭环验收
- ✅ 设计 11 项决策全部落地（语义正交 / 共享 Composer + 注入注册表 / 结构化负载 / Skill 出 `/` 命令 / arm-the-turn / 两级选择器 / 托盘 chip / Fork-first owner-scoped）。
- ✅ 集成把关：JSON key + 5 kind 字符串前后端逐字一致；`GET /documents` 无路由碰撞；owner 严校无越权泄漏；旧 token 兜底保留。
- ✅ live 症状级验证（frontend-verify skill）：`@图`→分组候选→选中落托盘 chip；`/`→内置 + live 后端 skill；5 端点 200 key 匹配；**console error 0**；既有图不退化（详见 04）。
- ✅ 已 push origin/main。

## 状态
**切片 1 已闭环。** 共享 Composer 机制经 live 验证稳定，冻结契约可复用。

## 后续（未启动，待用户确认）
- 切片 2 **doc**：`DocContextValue`→`references[]`，registry = codeset/diagram_set/writing_paradigm + doc skills（可与切片 4 并行）。
- 切片 3 **Cody**：页面感知注册表（按 route 选 registry）。
- 切片 4 **code-agent**：composer 补齐接入。
- 收尾：draw 接入稳定后删除 `MentionInput.tsx`。
- 可选增强：bare-`@` 改为展示「最近/全部」而非纯 type-to-search（当前为 `useCandidates` 空查询门禁，by design）。

---

## 切片 4（code-agent surface）交付（worktree-agent-ac04229d4b2d7e8b6）

### 现状（接入前）
- code-agent 页面 `codesets/[id]/agent/page.tsx` 的「自由提问」用裸 `<Textarea>` + 圆形 send，仅调 `api.agent.ask(projectId,{query})`，无 `@`/`/`。
- 后端 `POST /projects/:id/agent/ask` → `Handler.Ask` → `Engine.RunAsk` → `executeFreeForm` → `AgentLoop.RunFreeForm`，query 直接作 user message。无结构化引用 / 命令通路。
- 候选端点 + `/agent/skills?target_type=&scope=available` 过滤已由切片 1 落地，本切片直接复用，无新端点。

### 实施内容
**前端**
- 新增 `codesets/[id]/agent/codeRegistry.tsx`：referenceKinds = codeset / diagram_set（不含 writing/diagram 范式，§六 按表面过滤）；内置 `/clear`（清空活动会话）；`skillCommandQuery={targetType:'codeset'}`。
- `agent/page.tsx`：裸 Textarea → `<Composer registry={codeRegistry} .../>`；新增 references/command 状态；**自动把当前 codeset 作隐式默认 `@codeset` 引用**塞托盘（取 `api.projects.get` 的 name 作 label，可删）；发送后清空、effect 重新补回默认。
- `lib/api.ts` `agent.ask`：加法式新增 `references?`/`command?`，按冻结契约编码线上键 `references:[{kind,id,label}]`、`command:{skill_slug,builtin}`。

**后端**（不改切片 1 drawchat 代码）
- 新增 `pkg/agent/references.go`：本地镜像 drawchat resolver——owner 校验（Fork-first）+ 按 kind 分类水合（codeset 只注 project_id 句柄；diagram_set/document/范式限额 inline）+ rune 预算截断 + `loadCommandSkillPrompt`（arm-the-turn）+ `composeAskQuery`（把引用上下文 + 命令 prompt 折进本轮 query，带「用户问题」分隔块）。
- `pkg/agent/session.go`：`SessionStore.DB()` 访问器（nil-safe）供 resolver 取 owner-scoped 查询。
- `pkg/agent/engine.go`：新增 `RunAskWithContext(... refs, command ...)`；`RunAsk` 委托给它传 nil（orchestrator 等老调用方零改动）。
- `pkg/api/agent/handler.go`：`askRequest` 加 `references[]`/`command`，`Ask` 改调 `RunAskWithContext`。
- 新增 `pkg/agent/references_test.go`：clip/owner-drop/codeset-handle/diagram-inline/skill-prompt/composeAskQuery 单测，全过。
- i18n `agent.cmd.clear`（en+zh）。

### Resolver 选型
切片 2 未抽出共享 `refresolve` 包（`find pkg -name refresolve` 无结果），故**本地镜像** drawchat 的 resolver 行为落在 `pkg/agent/references.go`，kind 字符串 / 预算 / owner 校验逻辑与 drawchat 完全一致。注释标注：若后续抽共享包可整体迁移。**未改任何 drawchat 文件。**

### 验证
- `go build ./...` 通过；`go test ./pkg/agent/... ./pkg/api/agent/...` 全过；`go vet` 干净。
- 前端 `tsc --noEmit` EXIT=0、0 error（本 worktree 无 node_modules，临时只读 link ui-premium 的，查完删除，不污染该分支也不留 link）。
- **未做 live 症状级验证**：约束禁止碰 docker / live stack；live 验证留给主控集成 merge 后统一用 frontend-verify 跑（与切片 1 同流程）。

### 契约确认 / 合并重叠提示
- 发出的请求 JSON 键：`references:[{kind,id,label}]`、`command:{skill_slug?,builtin?}`，kind ∈ {codeset,diagram_set}（resolver 后端支持全 5 类，向后兼容）。**无契约偏离。**
- 与切片 2 潜在合并重叠文件：`lib/api.ts`（本切片只在 `agent.ask` 内加法式改动 + 顶部 type-only import）、`lib/i18n.tsx`（只加 `agent.cmd.clear` 两条）。改动局部、加法式，冲突风险低。

### 状态
**切片 4 代码完成，type-check + go build/test/vet 全绿。** 待主控集成 merge + live frontend-verify。
