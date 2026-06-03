# 03 方案设计

task: 202606030216-composer-mention-slash

决策依据 = **ADR 0015**（11 项决策 + 被拒方案）。本文不重复"为什么"，只给**实施级方案 + 冻结契约 + 并行切片计划**。

---

## A. 冻结契约（前后端并行的唯一缝，不得擅改；改需同步本节）

### A.1 资源 kind 枚举（前端 TS literal + 后端 Go const 必须一致）

| kind 字符串 | 实体 | 后端表 | id 语义 |
| --- | --- | --- | --- |
| `codeset` | Project | `projects` | project id |
| `diagram_set` | DiagramSet（图集） | `diagram_sets` | diagram id |
| `document` | Document（文档） | `documents` | document id |
| `writing_paradigm` | DocumentTemplate（写作范式） | `document_templates` | template id（后端取其 default version） |
| `diagram_paradigm` | DiagramTemplate（图范式） | `diagram_templates` | paradigm id（后端取其 default version） |

> 命名定调：用户口语「文章→document、图画→diagram_set、模板=范式=writing_paradigm，另有 diagram_paradigm」。symbol/file 不在 v1。

### A.2 结构化引用负载（chat 请求新增字段）

**Go（drawchat/dto.go，本切片落地；其它 composer 后续复用同形）**：
```go
type Reference struct {
    Kind  string `json:"kind"`  // 见 A.1 枚举
    ID    string `json:"id"`
    Label string `json:"label,omitempty"` // 仅供日志/回显，后端不信任
}

type CommandInvocation struct {
    SkillSlug string `json:"skill_slug,omitempty"` // skill-backed 领域命令（arm-the-turn）
    Builtin   string `json:"builtin,omitempty"`    // 内置转控（一般前端自处理，此处留扩展）
}

// Request 新增（加法、向后兼容）：
References []Reference        `json:"references,omitempty"`
Command    *CommandInvocation `json:"command,omitempty"`
```

**TS（前端，与上一致）**：
```ts
export type ReferenceKind =
  | 'codeset' | 'diagram_set' | 'document' | 'writing_paradigm' | 'diagram_paradigm'
export interface ComposerReference { kind: ReferenceKind; id: string; label?: string }
export interface ComposerCommand { skillSlug?: string; builtin?: string }
```
- draw 发送：`SubmitPayload` 新增 `references?: ComposerReference[]` + `command?: ComposerCommand`；**停止**往 `text` 内嵌 `@kind:value` token。
- 旧 message 内嵌 token 路径：后端**保留正则解析作向后兼容兜底**（老客户端/历史），但新前端不再产生 token。

### A.3 候选 LIST API 形状（统一约定）

所有 kind 的候选端点统一支持：`?q=<text>&page_size=<n>&scope=mine`，返回：
```json
{ "items": [ { "id": "...", "name": "...", "meta": { "engine": "...", "tags": [] } } ] }
```
- `scope=mine`：**owner-scoped，只返回当前用户拥有的资产**（Fork-first 原则；public 别人的不返回）。各端点已有的"我的"默认即可，关键是**不混入他人 public**。
- 各端点适配（后端 Track B 落地）：
  - `codeset`：`GET /projects` **新增 `q`**（前端早已传）。
  - `diagram_set`：`GET /diagrams?q=`（已支持）。
  - `document`：`GET /documents?q=` 或就近列表 **新增 `q`**（确认现有 document 列表端点并补搜索）。
  - `writing_paradigm`：`GET /doc-creation/templates` **新增 `q`**。
  - `diagram_paradigm`：`GET /diagram-paradigms?engine=&q=`（draw 传 engine；新增 `q`）。
- 前端候选适配层把各端点返回归一到上面的 `{items:[{id,name,meta}]}`。

### A.4 `/` 命令来源 API

- 领域命令：`GET /api/v1/agent/skills?target_type=<draw|document|codeset>&engine=<opt>&scope=available` → `{skills:[...]}`，**新增过滤**（按 target_type、可选 engine via config、visibility ∈ {system, 我的}）。draw 切片传 `target_type=draw&engine=<当前引擎>`。
- 内置转控命令：前端**静态注册**（`/clear` `/web` `/fullscreen` 等），不走后端。

### A.5 后端 per-kind 水合（resolver）行为

`resolveReferences(ctx, userID, refs) -> (injectedContext string, tools []Tool)`：
- 先**校验 owner**：每个 ref 必属 userID（否则丢弃 + 记日志），坐实 Fork-first。
- `diagram_set` / `writing_paradigm` / `diagram_paradigm`：取正文（图源码 / body_markdown），**限额 inline** 进 prompt 上下文（设单条与总额 token 上限，超限截断 + 标注）。
- `document`：取 markdown，限额 inline（长文截断）。
- `codeset`：**不 inline**；注入 project id 句柄 + 暴露/复用现有 codeset 检索工具，让 agent 按需查询。
- `command.skill_slug`：载入该 skill 的 `prompt` 拌进本轮 system prompt（arm-the-turn）。

---

## B. 前端共享 Composer 架构

新增 `web/app/src/components/composer/`（建议）：
- `Composer.tsx`：核心——`<textarea>`（CJK-IME 鲁棒）+ `@`/`/` 触发探测 + 键盘导航 + 提交。props 含 `registry`、`value`、`references`、`command`、`onChange`、`onReferencesChange`、`onCommandChange`、`onSubmit`。
- `ComposerRegistry` 类型（注入式）：
  ```ts
  interface ComposerRegistry {
    referenceKinds: ReferenceKindConfig[]   // 本表面可 @ 的 kind + 各自候选 fetcher + 图标/分组
    commands: CommandConfig[]               // 内置命令；skill 命令运行时按 A.4 拉取合并
    skillCommandQuery?: { targetType: string; engine?: string }
  }
  ```
- `MentionPopover.tsx`：内联浮层（按 kind 分组 + 焦点行紧凑预览：图集缩略图 / 范式一行）。
- `BrowseModal.tsx`：「浏览全部…」复用选源模态形（左列表/右预览）——**v1 先壳 + 基本列表**，深度预览可后续增强。
- `ReferenceTray.tsx`：托盘 chip（可删），仿 `DocContextTray`。
- `CommandChip.tsx`：模式 chip（arm-the-turn）。
- `useCandidates.ts`：归一各 kind 候选 fetch（A.3 形状）+ debounce。

draw 接入：`AIChat` 用 `<Composer registry={drawRegistry} .../>` 取代 `MentionInput`；`drawRegistry` = kinds[codeset, diagram_set, diagram_paradigm] + 内置命令 + `skillCommandQuery={targetType:'draw', engine}`。发送时把 `references`/`command` 放进 `SubmitPayload`。

> `MentionInput` 暂保留至 draw 接入验证通过后删除（避免半截状态）。

---

## C. 实施切片 + 并行计划

**切片 1（draw，本任务）= 参考实现**，按层并行（前端 / 后端 文件树不相交，低冲突）：

- **Track A（前端，worktree）**：抽 `Composer` + 注册表 + 托盘 + 两级选择器 + `/` 浮层/模式 chip；draw 接入；裸 token → 结构化 `references[]`/`command`。worktree 内 `pnpm/next build`（type-check）通过即可，**不碰 docker**。
- **Track B（后端，worktree）**：`drawchat.Request` 加 `references[]`/`command` + per-kind resolver（A.5）+ 候选端点补 `q`（A.3）+ `/agent/skills` 过滤（A.4）；保留旧 token 正则兜底。worktree 内 `go build`/`go test`，**不碰 docker、不碰 live stack**。
- **主控（我）**：先冻结本契约 → 派 A/B 后台并行 → 各自 commit 于其 worktree 分支 → 我 review diff + 集成 merge 到 main → 在主仓库 `docker compose build frontend && up -d --no-deps frontend`（仅前端，不动后端/DB）→ 用 `frontend-verify` skill 在 live 验证 draw 的 `@`/`/`。

**切片 2（doc）**：Composer 已稳定后，doc 接入（其 `DocContextValue` 映射到 `references[]`，registry = codeset/diagram_set/writing_paradigm + doc skills）。可与切片 4 并行。
**切片 3（Cody）**：攻页面感知注册表（按 route 选 registry）。
**切片 4（code-agent）**：composer 补齐接入。

## D. 兼容性 / 回滚

- 所有契约变更**加法式**：`references`/`command`/`q`/skill 过滤参数全部可选，老请求不受影响；旧 message 内嵌 token 保留正则兜底。
- 回滚：前端 draw 接入是单组件替换，回退到 `MentionInput` 即可；后端新增字段/端点参数不删旧路径，回滚只需前端停发新字段。

## E. 验证方案

- Track A：worktree type-check。Track B：`go build ./... && go test ./pkg/api/drawchat/... ./pkg/agent/tools/drawtools/...`。
- 集成后（主控）：`frontend-verify` 在 live draw 页——`@` 浮层分组/选中落 chip/发送结构化、`/` 浮层/模式 chip/arm-the-turn 发送；截图 + measure + console error 0；真实画图对话不退化。
