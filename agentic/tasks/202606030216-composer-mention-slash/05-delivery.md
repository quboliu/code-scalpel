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
