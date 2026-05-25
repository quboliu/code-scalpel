# 01 - 需求分析（PR2）

- Task ID: 202605240500-doc-collections-pr2
- 日期：2026-05-24
- 任务级别：A 级（含 DB schema 变更，按 CLAUDE.md 高风险流程 P 级附加要求处理）
- 前置：PR1 (`8f946a2`) 已 land

## 需求

PR1 完成卡片视觉与多选过滤后，用户决断推进 PR2，让标签系统从「flat string[]+hash 配色」升级为完整的「结构化标签 + 自动建议 + 管理工具」：

1. **结构化标签**：tag namespace（user/auto）+ 可手动改 color，持久化
2. **AI auto-tag**：LLM 给 doc 抽 3-5 个候选 tag（auto namespace）
3. **标签管理 UI**：rename / merge / delete / recolor
4. **Pin 置顶**：documents.is_pinned
5. **DropdownMenu**：替换 hover Trash，含 编辑/置顶/归档/删除
6. **Grid / List 视图切换**

## 非目标

- 不引入 favorite（与 Pin 重叠，留独立需求）
- 不做百分比灰度（个人/小团队工具）
- 不做完整 audit log UI（PR2.5 视需要再做）
- 不接 ReAct 工具循环（架构升级，独立 sprint）

## 输入

- PR1 已有：DocCard Hero + tagColor() / coverGradient() / extractFirstParagraph() / firstEmoji()
- 后端已有：Document model + GORM AutoMigrate + Skill 表 + extraction LLM 框架
- shadcn 已有：dropdown-menu、dialog、tooltip 等

## 输出（4 commit）

| Commit | 范围 |
|---|---|
| PR2a | 后端 schema（TagMetadata 表 + Document.IsPinned）+ Tag CRUD endpoints + go test |
| PR2b | 前端 TagPill 接 metadata 配色 + TagManagerDialog + DocCard DropdownMenu + Pin 排序 |
| PR2c | seed_skills 加 auto_tag + service.RunAutoTag + POST /documents/:id/auto-tag + DocSideModules 第 5 module |
| PR2d | tool bar Grid/List switcher + DocListItem 紧凑视图 + localStorage 持久 |

## 影响范围

- 后端：3-4 文件（models + service + handler + skill seed）+ 单测
- 前端：4-5 文件（page.tsx + TagManagerDialog 新组件 + DocSideModules 改 + DocListItem 新组件 + lib/api.ts）
- 数据：新表 `tag_metadata` + 字段 `documents.is_pinned`
- 部署：每个 commit 后 docker rebuild server + frontend

## 约束

- 每个 commit 后必须可独立部署 + 路由 200
- DB 变更必须可回滚（保留字段策略）
- 标签 rename/merge 必须用 DB transaction
- AI auto-tag 失败不能写 stub 数据
- 不破坏 PR1 的 hash fallback（metadata.color 为空时仍用 hash）

## 风险

详见 03-design.md 第三节 P 级风险评估表 + 灰度策略。

## 验收

详见 03-design.md 第二节验收策略；用户最终浏览器症状级清单将在 04-verification.md 各 commit 阶段记录。
