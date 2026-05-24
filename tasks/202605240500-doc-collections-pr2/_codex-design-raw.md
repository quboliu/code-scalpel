OpenAI Codex v0.133.0
--------
workdir: /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
model: gpt-5.3-codex-spark
provider: openai
approval: never
sandbox: read-only
reasoning effort: high
reasoning summaries: none
session id: 019e593d-ca97-7d93-8d91-219696c38081
--------
user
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

codex
## A. Tag Schema 推荐方案：**A3（新增 `tag_metadata`）**

**推荐：A3。**

- 选择原因：当前 `documents.tags` 是 `jsonb string[]`，若改为对象数组（A2）会触及几乎所有文档查询路径（列表、聚合、过滤、搜索联动），改造成本高且风险最大；纯前端命名约定（A1）虽然迁移快，但 namespace 和颜色可控性差，后续 `recolor/delete/merge` 只能靠“约定”维护，难以审计且易失效。  
- 结论：保留 `documents.tags` 为字符串数组，新增 `tag_metadata`（`name`、`namespace`、`color` 等元信息），实现“数据兼容 + 元信息扩展”。  
- 设计要点：
  1) `tag_metadata` 以 `name` 作为唯一键（或 `id+name` 双重键，若担心 rename 频繁，可加稳定 `id` 并保留 `canonical_name`）。  
  2) `documents.tags` 不迁移，仅将历史标签逐条“落地”到 `tag_metadata`（`user` 命名空间 + hash 默认色），并保证查询仍支持现有 `@>` 语义。  
  3) 列表页 `ListTags` 改为 `documents.tags` 去重后 `LEFT JOIN tag_metadata`；未命中元信息时回退 hash 颜色，避免线上报错。  
  4) 增加 `is_pinned`、`is_favorite`（`documents`）默认 false。  
- 已知代价与缓解：  
  - JOIN 成本增加；通过 `documents.tags` 的 GIN 索引 + `tag_metadata(namespace,name)` 复合索引抵消。  
  - rename/merge 需要批量更新 `documents.tags`（array 替换）以保持前端显示一致，属于可控一次性改造。  

---

## B. AI auto-tag 推荐方案：**B1 为主 + B2 暴露独立入口（增强版）**

**推荐：B1 + “轻量 B2”**（复用 extraction 框架实现 AI 能力，新增 `POST /documents/:id/auto-tag` 作为显式调用入口）。

- 具体建议：
  1) 新建 skill `auto_tag`（`target_type='document'`，可复用现有 API key 管理、重试策略、模型 fallback）。  
  2) LLM 返回严格 JSON：`{"tags":["...","..."]}`，最多 3-5 个，长度/重复/禁词校验。  
  3) 后端服务将结果映射到 tags 时：  
     - 新标签先补齐/更新 `tag_metadata`（`namespace='auto'`）；  
     - 自动标签与手工标签分层：建议覆盖**仅 auto 命名空间**，不覆盖用户手工添加的 `user` 标签；  
     - 默认保留用户标签，新增自动标签与其并集去重。  
  4) 提供 API 幂等语义：重复执行只会更新 `auto` 标签集合，便于“重跑”。  
- 为什么不只用 B2：仅建独立 endpoint 会造成技能链路重复；复用现有 extraction 机制可共享鉴权、失败处理、日志、重试体验。  
- B3（批量 indexer）建议作为 PR2 后置可选项：用于历史文档回填，不应阻塞 PR2 基础交付。  

---

## C. UI 入口推荐方案

**推荐：**  
- `AI auto-tag`：放在 `DocSideModules` 增加独立 module（按钮：**“AI 建议标签（重跑）”**，与现有 4 模块并列）。  
- `标签管理 Dialog`：放在列表页顶部标签工具栏旁边的齿轮入口（例如“标签设置”按钮），保持操作上下文在列表层。  
- `Pin/Favorite`：**全部放入 DropdownMenu**（与 Trash 替换同一入口），包含：编辑、置顶、归档、删除，并在菜单内对 pin 状态文案动态切换。  
- `Grid/List`：放在文档列表页搜索框与排序旁的视图切换工具条（icon toggle 或 segmented control），默认记忆到本地。  

**理由：**
- 避免在文档卡片堆叠多个按钮导致移动端拥挤；  
- `DocSideModules` 已有技能感知入口模型，auto-tag 放在这里最符合“文档上下文 + 可触发动作”；  
- 所有高频操作集中于 Dropdown 后，列表密度可控，降低误操作（尤其“归档/删除”）。  

---

## D. PR2 分 commit 颗粒度与交付顺序

1. **PR2a：后端基础模型与存储改造（阻断性最低）**  
   - 新增 `tag_metadata` 与 `documents.is_pinned/is_favorite`。  
   - 自动补齐历史 tag 元数据、调整 `ListTags` 与筛选逻辑（兼容 `@>`）。  
   - 输出：仅后端可运行，验证：启动/编译、标签列表返回、基础 SQL 可用。  
2. **PR2b：Tag CRUD + 合并/重命名/删除接口**  
   - 提供后台 Tag 管理 API（namespace、颜色、合并逻辑、重命名级联更新 tags 数组）。  
   - 输出：接口可独立被前端调用；验证：一条 doc + 多条标签场景下并查。  
3. **PR2c：Pin/Favorite + Dropdown 菜单改造**  
   - 在 DocCard/列表项接入菜单动作（编辑/置顶/归档/删除），同步状态回写。  
   - 优先完成 hover 互换与菜单无障碍交互。  
   - 输出：UI 交互可快速验收，不依赖 auto-tag。  
4. **PR2d：标签管理 Dialog + Grid/List 切换**  
   - 列表页顶部工具栏落地：标签齿轮、视图切换。  
   - 与 PR2a/b 数据结构联动。  
   - 输出：可见性和可用性验证通过。  
5. **PR2e：AI auto-tag（推荐在此独立提交）**  
   - 新建 `auto_tag` skill + endpoint + UI module。  
   - 与现有 DocSideModules 运行/重跑清晰对齐。  
   - 输出：用户可在详情页触发并观察 tags 更新。  

> 每个 commit 均可独立 `docker rebuild + 人工 smoke`，且不建议将 PR2e 与 PR2c 混合提交，减少回滚成本。  

---

## E. P 级风险评估表（DB/schema 变更）

| 风险项 | 触发场景 | 影响 | 严重性 | 缓解与回滚 |
|---|---|---|---|---|
| `tag_metadata` 引入不完整 | 文档标签未写入元信息 | 标签颜色/命名空间展示异常 | 中 | 服务端读取时 fallback hash + 名称，启动期补齐历史；回滚时保留原 query 逻辑回退为纯 `documents.tags` |
| `tag_metadata` 与 `documents.tags` 脱节 | rename/merge SQL 未覆盖边界 | 过滤/显示错误 | 高 | 增加事务化操作与幂等更新；关键变更后加自愈脚本；回滚时可回退到 A1 类行为 |
| `is_pinned` 字段引入 | 未兼容旧查询或默认值未生效 | 列表顺序/收藏错乱 | 中 | 默认 false + 兼容 SQL；回滚采用 GORM 去字段可行性回退（迁移层） |
| Auto-tag LLM 输出不可解析 | 模型输出漂移 | UI 无法更新/重复失败 | 中 | 严格 JSON schema 校验 + 回退提示 + 重试；回滚时可停用 endpoint |
| Dropdown 菜单误操作 | 归档/删除动作未确认 | 数据损失 | 高 | 二次确认、乐观状态 + 乐观日志，短期可下线批量删除入口 |
| 合并时性能退化 | 大量 docs 的 tags 数组更新 | 执行时延/锁竞争 | 中 | 分批更新 + 可观测监控，必要时后台异步；回滚为只读模式 + 禁止写操作 |


**灰度与监控建议（PR2 强制）：**
- 灰度：先对 10% 用户开放 `auto_tag` 与 `tag_metadata` 写入，观察 24h。  
- 监控：`tag_metadata` miss rate、auto-tag 成功率、auto-tag 平均时延、菜单关键动作错误率、merge/recolor 后的查询耗时 p95。  
- 回滚触发阈值建议：  
  - auto-tag 失败率 > 15% 连续 10 分钟；  
  - 标签列表 API P95 > 800ms 且关联 `tag_metadata` JOIN。  

---

**给用户的最少决断点清单（不超过 3 个）**
1. 是否确认 `documents.tags` 保持 `string[]`，通过新建 `tag_metadata` 承载 namespace/color（A3）？  
2. 是否同意 `auto-tag` 采用 “复用 extraction skill 框架 + 独立 `/auto-tag` 执行入口”（B1+B2）？  
3. 是否将 `Pin/Favorite` 放入 `DropdownMenu`，并将 `Grid/List` 放在列表页工具条作为独立开关？
tokens used
13,105
## A. Tag Schema 推荐方案：**A3（新增 `tag_metadata`）**

**推荐：A3。**

- 选择原因：当前 `documents.tags` 是 `jsonb string[]`，若改为对象数组（A2）会触及几乎所有文档查询路径（列表、聚合、过滤、搜索联动），改造成本高且风险最大；纯前端命名约定（A1）虽然迁移快，但 namespace 和颜色可控性差，后续 `recolor/delete/merge` 只能靠“约定”维护，难以审计且易失效。  
- 结论：保留 `documents.tags` 为字符串数组，新增 `tag_metadata`（`name`、`namespace`、`color` 等元信息），实现“数据兼容 + 元信息扩展”。  
- 设计要点：
  1) `tag_metadata` 以 `name` 作为唯一键（或 `id+name` 双重键，若担心 rename 频繁，可加稳定 `id` 并保留 `canonical_name`）。  
  2) `documents.tags` 不迁移，仅将历史标签逐条“落地”到 `tag_metadata`（`user` 命名空间 + hash 默认色），并保证查询仍支持现有 `@>` 语义。  
  3) 列表页 `ListTags` 改为 `documents.tags` 去重后 `LEFT JOIN tag_metadata`；未命中元信息时回退 hash 颜色，避免线上报错。  
  4) 增加 `is_pinned`、`is_favorite`（`documents`）默认 false。  
- 已知代价与缓解：  
  - JOIN 成本增加；通过 `documents.tags` 的 GIN 索引 + `tag_metadata(namespace,name)` 复合索引抵消。  
  - rename/merge 需要批量更新 `documents.tags`（array 替换）以保持前端显示一致，属于可控一次性改造。  

---

## B. AI auto-tag 推荐方案：**B1 为主 + B2 暴露独立入口（增强版）**

**推荐：B1 + “轻量 B2”**（复用 extraction 框架实现 AI 能力，新增 `POST /documents/:id/auto-tag` 作为显式调用入口）。

- 具体建议：
  1) 新建 skill `auto_tag`（`target_type='document'`，可复用现有 API key 管理、重试策略、模型 fallback）。  
  2) LLM 返回严格 JSON：`{"tags":["...","..."]}`，最多 3-5 个，长度/重复/禁词校验。  
  3) 后端服务将结果映射到 tags 时：  
     - 新标签先补齐/更新 `tag_metadata`（`namespace='auto'`）；  
     - 自动标签与手工标签分层：建议覆盖**仅 auto 命名空间**，不覆盖用户手工添加的 `user` 标签；  
     - 默认保留用户标签，新增自动标签与其并集去重。  
  4) 提供 API 幂等语义：重复执行只会更新 `auto` 标签集合，便于“重跑”。  
- 为什么不只用 B2：仅建独立 endpoint 会造成技能链路重复；复用现有 extraction 机制可共享鉴权、失败处理、日志、重试体验。  
- B3（批量 indexer）建议作为 PR2 后置可选项：用于历史文档回填，不应阻塞 PR2 基础交付。  

---

## C. UI 入口推荐方案

**推荐：**  
- `AI auto-tag`：放在 `DocSideModules` 增加独立 module（按钮：**“AI 建议标签（重跑）”**，与现有 4 模块并列）。  
- `标签管理 Dialog`：放在列表页顶部标签工具栏旁边的齿轮入口（例如“标签设置”按钮），保持操作上下文在列表层。  
- `Pin/Favorite`：**全部放入 DropdownMenu**（与 Trash 替换同一入口），包含：编辑、置顶、归档、删除，并在菜单内对 pin 状态文案动态切换。  
- `Grid/List`：放在文档列表页搜索框与排序旁的视图切换工具条（icon toggle 或 segmented control），默认记忆到本地。  

**理由：**
- 避免在文档卡片堆叠多个按钮导致移动端拥挤；  
- `DocSideModules` 已有技能感知入口模型，auto-tag 放在这里最符合“文档上下文 + 可触发动作”；  
- 所有高频操作集中于 Dropdown 后，列表密度可控，降低误操作（尤其“归档/删除”）。  

---

## D. PR2 分 commit 颗粒度与交付顺序

1. **PR2a：后端基础模型与存储改造（阻断性最低）**  
   - 新增 `tag_metadata` 与 `documents.is_pinned/is_favorite`。  
   - 自动补齐历史 tag 元数据、调整 `ListTags` 与筛选逻辑（兼容 `@>`）。  
   - 输出：仅后端可运行，验证：启动/编译、标签列表返回、基础 SQL 可用。  
2. **PR2b：Tag CRUD + 合并/重命名/删除接口**  
   - 提供后台 Tag 管理 API（namespace、颜色、合并逻辑、重命名级联更新 tags 数组）。  
   - 输出：接口可独立被前端调用；验证：一条 doc + 多条标签场景下并查。  
3. **PR2c：Pin/Favorite + Dropdown 菜单改造**  
   - 在 DocCard/列表项接入菜单动作（编辑/置顶/归档/删除），同步状态回写。  
   - 优先完成 hover 互换与菜单无障碍交互。  
   - 输出：UI 交互可快速验收，不依赖 auto-tag。  
4. **PR2d：标签管理 Dialog + Grid/List 切换**  
   - 列表页顶部工具栏落地：标签齿轮、视图切换。  
   - 与 PR2a/b 数据结构联动。  
   - 输出：可见性和可用性验证通过。  
5. **PR2e：AI auto-tag（推荐在此独立提交）**  
   - 新建 `auto_tag` skill + endpoint + UI module。  
   - 与现有 DocSideModules 运行/重跑清晰对齐。  
   - 输出：用户可在详情页触发并观察 tags 更新。  

> 每个 commit 均可独立 `docker rebuild + 人工 smoke`，且不建议将 PR2e 与 PR2c 混合提交，减少回滚成本。  

---

## E. P 级风险评估表（DB/schema 变更）

| 风险项 | 触发场景 | 影响 | 严重性 | 缓解与回滚 |
|---|---|---|---|---|
| `tag_metadata` 引入不完整 | 文档标签未写入元信息 | 标签颜色/命名空间展示异常 | 中 | 服务端读取时 fallback hash + 名称，启动期补齐历史；回滚时保留原 query 逻辑回退为纯 `documents.tags` |
| `tag_metadata` 与 `documents.tags` 脱节 | rename/merge SQL 未覆盖边界 | 过滤/显示错误 | 高 | 增加事务化操作与幂等更新；关键变更后加自愈脚本；回滚时可回退到 A1 类行为 |
| `is_pinned` 字段引入 | 未兼容旧查询或默认值未生效 | 列表顺序/收藏错乱 | 中 | 默认 false + 兼容 SQL；回滚采用 GORM 去字段可行性回退（迁移层） |
| Auto-tag LLM 输出不可解析 | 模型输出漂移 | UI 无法更新/重复失败 | 中 | 严格 JSON schema 校验 + 回退提示 + 重试；回滚时可停用 endpoint |
| Dropdown 菜单误操作 | 归档/删除动作未确认 | 数据损失 | 高 | 二次确认、乐观状态 + 乐观日志，短期可下线批量删除入口 |
| 合并时性能退化 | 大量 docs 的 tags 数组更新 | 执行时延/锁竞争 | 中 | 分批更新 + 可观测监控，必要时后台异步；回滚为只读模式 + 禁止写操作 |


**灰度与监控建议（PR2 强制）：**
- 灰度：先对 10% 用户开放 `auto_tag` 与 `tag_metadata` 写入，观察 24h。  
- 监控：`tag_metadata` miss rate、auto-tag 成功率、auto-tag 平均时延、菜单关键动作错误率、merge/recolor 后的查询耗时 p95。  
- 回滚触发阈值建议：  
  - auto-tag 失败率 > 15% 连续 10 分钟；  
  - 标签列表 API P95 > 800ms 且关联 `tag_metadata` JOIN。  

---

**给用户的最少决断点清单（不超过 3 个）**
1. 是否确认 `documents.tags` 保持 `string[]`，通过新建 `tag_metadata` 承载 namespace/color（A3）？  
2. 是否同意 `auto-tag` 采用 “复用 extraction skill 框架 + 独立 `/auto-tag` 执行入口”（B1+B2）？  
3. 是否将 `Pin/Favorite` 放入 `DropdownMenu`，并将 `Grid/List` 放在列表页工具条作为独立开关？
