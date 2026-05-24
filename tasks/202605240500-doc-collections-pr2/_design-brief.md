# PR2 设计简报

- Task ID: 202605240500-doc-collections-pr2
- 日期：2026-05-24
- 前置：PR1（task 202605240439）已 land commit `8f946a2`：Hero 卡 + hash 配色 + 多选 OR 过滤
- 用户决断（PR1 阶段已确认）：「PR2 一起起动，但串行」

## PR2 范围（用户既有期望）

1. **DB schema 升级** — 让标签有 namespace（auto/user）+ color（可手动覆盖 hash 配色）
2. **AI auto-tag** — 调 LLM 给 doc 自动建议 3-5 个 tag
3. **标签管理 UI** — rename / merge / delete / recolor
4. **Pin / Favorite** — 置顶 doc
5. **DropdownMenu** — 替换 hover Trash，含 编辑/置顶/归档/删除
6. **Grid / List** 视图切换

## 关键现状（已 Explore 摸清，详见 02-current-state.md）

| 维度 | 现状 |
|---|---|
| DB migration | GORM AutoMigrate，加字段在 model 即可，无显式 SQL；`is_pinned`/`is_favorite` 不存在 |
| documents.tags | `jsonb string[]`；`ListTags` 用 `jsonb_array_elements_text` 聚合；filter 用 `@>` |
| Agent extraction | 完整框架：`skills` 表 + `POST /documents/:id/extract` + DeepSeek + stub 降级 + DocSideModules 「运行/重跑/清空」UI |
| 现有 skill 三件套 | `structure` / `format` / `reasoning`（写回 `attachments` 各 key） |
| Drawer | 不存在；用 Dialog 替代 |
| DropdownMenu | 现成可用（参考 SpaceTreeNode.tsx） |
| 前端 detail 页 | DocSideModules 右栏已有 4 module 模板（framework + 3 agent module） |

## 关键技术决断点（请独立给出方案）

### A. tag schema 怎么改？

| 方案 | 描述 | 优 | 缺 |
|---|---|---|---|
| A1 前端约定 | tag name 加前缀 `auto:foo` 标识 namespace；颜色仍 hash | 0 schema | namespace 弱、颜色不可改 |
| A2 documents.tags 改 jsonb 对象数组 | `[{name, namespace, color}]` | 字段聚合 | data migration 转换+所有查询改写 |
| **A3 新建 tag_metadata 表** | `(name PK, namespace, color, description, created_by, created_at)`；documents.tags 仍 string[] 引用 name；LEFT JOIN | 零 doc 迁移压力 + namespace/color 持久化 | 多 1 个表 |

### B. AI auto-tag 链路怎么设计？

| 方案 | 描述 |
|---|---|
| B1 复用 extraction skill 框架 | 新 skill `auto_tag`（target_type='document'），prompt 让 LLM 输出 JSON `{tags: [...]}`；service 解析后合并 user tags + auto tags 写回 `documents.tags`（含 namespace=auto） |
| B2 独立 endpoint | `POST /documents/:id/auto-tag`，独立 service.go 函数 |
| B3 批量 indexer | 后台 worker 给所有未打 tag 的 doc 自动跑 |

### C. UI 入口在哪？

- AI auto-tag 入口：DocSideModules 第 5 个 module？还是详情页顶部独立按钮？
- 标签管理 Dialog：列表页顶部 Tags 旁齿轮 icon？还是单独 settings 页？
- Pin 入口：DocCard 右上角独立 Pin icon？还是塞进 DropdownMenu？
- Grid/List 切换：tool bar 哪个位置？

### D. PR2 拆分

总工作量 10-14h，建议拆 4-5 个 commit：
1. PR2a：schema 升级（tag_metadata 表 + is_pinned + 后端 listTags 改 + Tag CRUD endpoint）
2. PR2b：标签管理 Dialog UI + Pin/Favorite UI 接入
3. PR2c：AI auto-tag（skill + service + DocSideModules 入口）
4. PR2d：DocCard DropdownMenu + Grid/List 视图切换
5. （可选）PR2e：批量 indexer

每个 commit 后都可独立 docker rebuild + 用户验证。

### E. 风险与回滚

按 CLAUDE.md DB schema 变更属 P 级，必须给：
- 风险评估
- 回滚方案（GORM 加字段 vs 删字段；tag_metadata 表 drop 是否安全）
- 灰度建议

## 请你（codex spark）独立给出方案

按 A/B/C/D/E 5 节回答（800-1500 字）：
1. 每节给推荐 + 理由
2. D 节给具体 commit 粒度
3. E 节给 P 级风险评估表
4. 最末给「给用户的最少决断点清单」（不超过 3 个，避免决策疲劳）

不要参考 claude 方案，独立思考。**只出方案，不改任何代码。**
