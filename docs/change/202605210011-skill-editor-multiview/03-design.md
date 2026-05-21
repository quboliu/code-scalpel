# 方案设计

## 文档信息

- Task ID: 202605210011-skill-editor-multiview
- 日期: 2026-05-21
- 任务分级: A 级

## 候选方案对比

### 议题一：源码编辑器控件

| 方案 | 说明 | 取舍 |
| --- | --- | --- |
| A Monaco | 复用已装的 `@monaco-editor/react`，带语法高亮/括号匹配 | **选定**。零新增依赖，体验贴近 VSCode |
| B 增强 textarea | 等宽 textarea | 否决。体验差，且 Monaco 已现成 |

### 议题二：SKILL.md 的 frontmatter 解析

| 方案 | 说明 | 取舍 |
| --- | --- | --- |
| A 引入 YAML 库 | 加 `js-yaml`/`yaml` 依赖 | 否决。会触碰 `package-lock.json`（已知构建坑） |
| B 手写最小解析器 | frontmatter schema 固定（6 个字段），手写 parse/serialize | **选定**。零依赖、完全可控 |

### 议题三：三视图的真相模型

参考 VSCode（`settings.json` 是唯一真相，UI 是视图）：

- **草稿对象 `draft` 是唯一真相**，表单 / JSON / SKILL.md 都是它的视图。
- JSON 视图覆盖 `draft` 的全部可编辑字段（完整投影）。
- SKILL.md 视图是**有损视图**，只投影 freeform 相关字段；解析回写时只更新这些
  字段，其余字段保持 `draft` 原值。
- SKILL.md 视图仅对 `execution_mode === 'freeform'` 的技能开放。

## 最终方案

### 一、SkillEditor 重构为三视图 Tab 编辑器

`web/app/src/components/skills/skill-editor.tsx` 重构：

- 内部以一个 `draft` 对象（`SkillDraft`）持有全部可编辑字段，作为唯一真相。
- 顶部三个 Tab：**表单 / JSON / SKILL.md**。
  - 表单：所有技能可用。
  - JSON：所有技能可用。
  - SKILL.md：仅 freeform 技能可用（strategy 技能下该 Tab 禁用并提示）。

#### 表单视图补全字段

在现有基础上补全编辑控件：

- `slug`：新建可填（留空则由后端按 name 生成）；编辑态只读展示。
- `category`：下拉（analysis / generation / exploration / custom）。
- `target_type`：下拉（codeset / document）。
- `allowed_tools`：工具多选（freeform 关键字段）；含 `*`（全部工具）选项。
- `icon` / `color`：文本输入（lucide 图标名 / tailwind 色键）。
- `model_provider` / `model_name`：文本输入（留空表示用默认）。
- `config`：当 `target_type === 'document'` 时提供 `output_shape` 字符串列表
  编辑；其余情况 `config` 仅在 JSON 视图编辑（自由结构）。

#### JSON 视图

- Monaco（language=`json`）。
- 进入时由 `draft` 序列化为带缩进的 JSON 文本（仅含可编辑字段，不含
  `id` / `visibility` / `owner_id` / `project_id` / 时间戳等系统字段）。
- 文本变化时实时 `JSON.parse` + 轻量校验：成功则回写 `draft`；失败则记录错误
  信息、`draft` 不更新。

#### SKILL.md 视图

- Monaco（language=`markdown`）。
- 进入时由 `draft` 序列化为 `SKILL.md` 文本（YAML frontmatter + 正文 prompt）。
- frontmatter 字段对齐后端 `skill_md.go`：`name / description / allowed_tools /
  category / icon / color`；正文 = `prompt`。
- 文本变化时解析：成功则把上述字段回写 `draft`（`execution_mode` 固定为
  `freeform`，其余未表达字段保持原值）；失败则记录错误。

#### 视图切换与保存的同步规则

- 表单控件直接读写 `draft`。
- JSON / SKILL.md 视图内编辑：实时解析，解析成功即同步 `draft`，因此 `draft`
  始终是最近一次「有效」状态。
- 切换 Tab 或点击保存时：若当前源码视图存在未解决的解析错误，**阻止操作并提示
  先修正**，避免脏状态。
- 保存仍走 `api.agent.createSkill` / `updateSkill`，用 `draft` 组装请求。

### 二、新增 SKILL.md 序列化/解析工具

新建 `web/app/src/components/skills/skill-md.ts`：

- `skillToMarkdown(draft): string`——把草稿序列化为 SKILL.md 文本。
- `markdownToSkill(text): { fields: Partial<SkillDraft> } | { error: string }`
  ——解析 SKILL.md 文本。
- frontmatter 以 `---` 分隔；手写解析支持 `key: value` 与
  `key: [a, b, c]`（数组，对应 `allowed_tools`），与后端格式保持一致。

### 三、后端 handler 字段补全（不动 model 与引擎）

- `createSkillRequest` 增加 `target_type`、`config`、`model_provider`、
  `model_name` 字段；`CreateSkillHandler` 写入这些字段。
- `UpdateSkillHandler` 字段白名单增加 `category`、`model_provider`、
  `model_name`。
- `slug` 保持不可更新。

## 变更点清单

| # | 文件 | 变更 |
| --- | --- | --- |
| 1 | `pkg/api/agent/handler.go` | `createSkillRequest` 补字段；`CreateSkillHandler` 写入；`UpdateSkillHandler` 白名单补 `category`/`model_provider`/`model_name` |
| 2 | `web/app/src/components/skills/skill-md.ts` | 新增：SKILL.md 序列化/解析 |
| 3 | `web/app/src/components/skills/skill-editor.tsx` | 重构为三视图 Tab 编辑器，表单补全字段 |

前端 `api.ts` 无需改动（类型已足够宽）。`skill-detail-modal.tsx` 与
`decks/page.tsx` 对 `SkillEditor` 的调用签名不变，无需改动。

## 接口 / 数据结构 / 配置变更

- 数据库：无变更。
- HTTP 接口：`POST /agent/skills` 与 `PUT /agent/skills/:id` 新增可识别字段
  （`target_type` / `config` / `model_provider` / `model_name` / `category`）。
  属**只增不减的兼容性扩展**，旧请求行为不变。
- 无配置 / 部署脚本变更。

## 兼容性影响

- `SkillEditor` 对外 props（`skill` / `availableTools` / `onSave` /
  `onCancel`）保持不变，调用方零改动。
- handler 字段白名单只增不减，既有前端调用不受影响。
- SKILL.md 视图序列化格式与后端 `skill_md.go` 解析格式一致，前端导出的
  SKILL.md 文本可被后端正确解析。

## 回滚方案

- 纯代码改动，无数据变更。`git revert` 本次提交即可完整回滚。

## 验证方案

- 后端：`go build ./...`、`go vet`。
- 前端：`tsc --noEmit`、Docker `next build`。
- 重建并部署 `server` / `frontend` 镜像。
- 接口级验证：用既有 `verify_skills.py` 思路，验证 create/update 能正确写入
  补全的字段（`category` / `target_type` / `model_*` / `config`）。
- 无头冒烟：`/skills`、`/codesets/[id]/agent/decks` 返回 200。
- 客户端目测（需用户）：三视图切换、源码↔表单同步、语法错误拦截。
