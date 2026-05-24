# 交付总结与闭环

## 文档信息

- Task ID: 202605210011-skill-editor-multiview
- 日期: 2026-05-21
- 任务分级: A 级

## 一、变更说明

### 改了什么

把技能编辑器从单一表单升级为 **表单 / JSON / SKILL.md 三视图编辑器**（参考
VSCode「Settings UI ⇄ settings.json」范式），并补全此前未暴露的可编辑字段。

1. **三视图编辑器**：`SkillEditor` 内部以 `draft` 草稿对象为唯一真相，三视图
   都是它的投影：
   - 表单：所有技能可用，补全字段编辑。
   - JSON：所有技能可用，draft 的完整投影，Monaco 编辑。
   - SKILL.md：仅 freeform 技能可用，YAML frontmatter + markdown 正文，Monaco 编辑。
2. **表单补全字段**：分类、作用对象、工具白名单（此前完全无 UI）、图标、颜色、
   模型提供商/名称、文档技能的输出结构（output_shape）。
3. **后端字段补全**（handler 层）：`create` 接口补 `target_type` / `config` /
   `model_provider` / `model_name`；`update` 白名单补 `category` /
   `model_provider` / `model_name`，并把 `config` 改为按 JSON 字符串存入。

### 为什么这么改

- 旧编辑器只有表单一种视图、且只暴露约半数字段，`allowed_tools` 甚至无任何
  编辑入口——无法满足「像 VSCode 那样既表单改也源码改」的诉求。
- freeform 技能与 SKILL.md 天然同构（后端 `skill_md.go` 已在用该格式），把
  这条单向通道补成编辑器里的双向视图，心智成本低。
- 后端 create/update 字段集合不完整，即便前端补了控件部分字段也会被丢弃，
  故同步补齐 handler。

### 改动了哪些文件

| 文件 | 变更 |
| --- | --- |
| `pkg/api/agent/handler.go` | `createSkillRequest` 补 4 字段；`CreateSkillHandler` 写入；`UpdateSkillHandler` 白名单补 `category`/`model_provider`/`model_name`，`config` 改为 JSON 序列化存储 |
| `web/app/src/components/skills/skill-md.ts` | 新增：SKILL.md 序列化/解析（手写最小 frontmatter 解析，对齐后端 schema） |
| `web/app/src/components/skills/skill-editor.tsx` | 重构为三视图 Tab 编辑器，表单补全所有字段 |

### 配置/接口/数据变更

- 数据库：无变更。
- HTTP 接口：`POST /agent/skills`、`PUT /agent/skills/:id` 新增可识别字段，
  属**只增不减的兼容性扩展**，旧请求行为不变。
- `config` 字段处理修正：update 时由「直接赋值」改为「JSON 序列化后存入」——
  此前前端从不传 config，该修正不影响任何既有调用。
- 无配置/部署脚本变更。

### 回滚预案

- 纯代码改动、无数据变更，`git revert` 本次提交即可完整回滚。

### 已知限制

- SKILL.md 是有损视图：只覆盖 freeform 相关字段（name / description /
  allowed_tools / category / icon / color / 正文 prompt），不表达 steps /
  execution_mode / output_format / target_type / config / model；该视图仅对
  freeform 技能开放，strategy 技能的 SKILL.md Tab 为禁用态。
- JSON 视图编辑 `slug` 在编辑态不生效（slug 是稳定标识，更新接口本就不接受）。
- 本任务为技能演进路线的「阶段一」，不含附件（L2）、脚本沙箱（L3）、编排
  升级（L4）；脚本路线（SKILL.md bundle vs 预置工具）按用户决定留待 L3 再定。

## 二、闭环验收

### 需求是否完成

三视图编辑器与字段补全已实现并通过后端验证；三视图的客户端交互待用户目测。

### 验收项逐条核对

| # | 验收标准 | 状态 | 证据 |
| --- | --- | --- | --- |
| 1 | 编辑器有 表单/JSON/SKILL.md 三视图 | ⏳ 待目测 | 代码已实现三 Tab |
| 2 | 表单可编辑全部列出的字段 | ⏳ 待目测 | 代码已补全控件；后端字段写入已 PASS |
| 3 | 视图间改动一致同步 | ⏳ 待目测 | draft 单一真相 + 双向序列化已实现 |
| 4 | 源码语法错误时提示且拦截切换/保存 | ⏳ 待目测 | 代码已实现 jsonError 拦截 |
| 5 | SKILL.md 仅 freeform、格式与后端一致 | ⏳ 待目测 | 前端 frontmatter schema 对齐 `skill_md.go` |
| 6 | 保存后字段正确落库 | ✅ 后端已验证 | `verify_skills_v2.py`：create/update 补全字段全部 PASS |
| 7 | 后端 `go build`/`go vet`、前端 `tsc`/`next build` 通过 | ✅ | 见 04 文档第一节 |
| 8 | 详情弹窗与项目工作台两处编辑器均正常 | ⏳ 待目测 | 两页面 SSR 冒烟 200；交互待目测 |

### 验证证据

- 后端 `go build` / `go vet`：通过。
- 前端 `tsc`：本次改动文件全部无错；Docker `next build`：通过（exit 0）。
- 后端接口级验证：`verify_skills_v2.py` 全部 PASS——`category` / `target_type` /
  `model_provider` / `model_name` / `config` / `icon` / `color` / `allowed_tools`
  的创建与更新均正确落库。
- 无头冒烟：`/skills`、`/codesets/[id]/agent/decks`、`/health`、`/ready` 均 200。

详见 `04-verification.md`。

### 遗留问题

- **客户端目测未完成**：三视图切换、源码↔表单同步、Monaco 渲染、语法错误拦截
  属客户端 JS 渲染，无头环境无法验证，需用户在浏览器确认
  （`04-verification.md` 第六节 7 项）。

### 上线建议 / 是否可发布

- 后端字段补全已通过接口级验证，**后端可发布**。
- 前端代码已部署、`next build` 通过；但按 CLAUDE.md 调试纪律，三视图交互未取得
  症状级证据前，整体结论为「**代码已就绪并部署，等待用户浏览器目测确认**」。

### 后续待办

- 用户完成 `04-verification.md` 第六节 7 项浏览器目测；若有问题，按 CLAUDE.md
  调试纪律在浏览器 Console / Network 收证据后反馈。
- 技能演进后续阶段（L2 附件 / L3 脚本沙箱 / L4 编排）各自独立立项。
