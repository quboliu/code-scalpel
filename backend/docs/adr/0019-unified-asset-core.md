# ADR 0019：统一资产内核——owner / visibility / publish / fork 一把梯子

- 状态：accepted（2026-06-11 用户拍板）
- 日期：2026-06-11
- 级别：P（数据库结构 + 公共接口）
- 上游：GOAL.md 基座 1（北极星）、v2 概设 D4（docs/design/v2-overall-design.md）、ADR 0013（资产模型语义）
- 立场：无用户、无兼容包袱——按目标形态直接重建，不做兼容垫片、不走渐进 strangler；对等验证后一次切换。

## 一、问题：三套各表的现状（字段级证据见任务 202606110845 盘点）

七类资产实体在 owner / 可见性 / 发布 / fork 四个维度上各自为政：

| 实体 | owner | 可见性 | 发布 | fork 血缘 |
| --- | --- | --- | --- | --- |
| Project | `owner_id` NOT NULL | `visibility` 枚举 | 无（开关即发布） | 无 |
| DocumentCollection | `owner_id` | `visibility`（裸 string） | 无 | 无 |
| Document | **分裂**：`created_by` + collection.owner_id 间接 | **无本表字段**（隐含于 collection） | `published_revision_id` | `forked_from_document_id` + `_revision_id` |
| DiagramSet | `owner_id` **nullable**（NULL=builtin） | **无 visibility 列**：`source_kind` + `published_version_no` 双字段推断 | `published_version_no`（int） | `forked_from_diagram_set_id` |
| DocumentTemplate | `owner_id` nullable | `visibility` | **无快照**：发布=latest 直接暴露 | **无** |
| DiagramTemplate | `owner_id` nullable | `visibility` | 无快照（同上） | `forked_from_template_id` |
| Skill | `owner_id` nullable | `visibility` | 无快照 | **CopySkill 不写血缘，断链** |
| Routine | **`user_id`**（命名不一致） | `visibility` | 无 | `forked_from` 字段存在但无实现 |

由此产生的实际损害：

1. **权限谓词无法统一**：同是"公开资产"，DiagramSet 走 `source_kind='builtin' OR published_version_no IS NOT NULL`，Skill 走 `visibility='public'`，Document 要 JOIN collection——Market、@ 引用、Fork 校验各写一套过滤，已出过 `IN (Public, Public)` 这类机械替换 bug（M0 S4）。
2. **Document 鉴权双字段分裂**：`created_by` 与 `collection.owner_id` 无约束保证一致，发布鉴权只看 `created_by`（publish_service.go:34），协作场景下语义悬空。
3. **范式与 Skill 无草稿隔离**：发布即暴露 latest，编辑立刻影响全部消费者，与「快照发布、半成品不漏」的可见性脊椎（CONTEXT.md）直接冲突。
4. **fork 血缘残缺**：Skill 拷贝断链、Routine 有字段无实现、两处 Document fork 粒度不一致、DiagramSet fork 无幂等。

## 二、候选方案

**方案 A：单一 assets 总表 + 类型子表（class table inheritance）。** 一张 `assets(id, kind, owner_id, visibility, published_version_id, forked_from_id)` 总表，各类型表挂 FK。统一最彻底，但全部主键迁移、全部外键改向，查询多一跳 JOIN，对 GORM 模型是伤筋动骨且收益主要在"谓词统一"——谓词统一不需要物理总表。

**方案 B：同构列收敛（每表自带统一三件套）+ `pkg/assets` 内核统一语义。** 各资产表保留独立主键与专有列，但 owner / visibility / publish / fork 四组列**同名、同型、同语义**，查询谓词与 fork/publish 流程收敛到 `pkg/assets` 单一实现（scope builder + 通用操作），各 service 只做类型适配。

**方案 C：维持现状 + 文档约定。** 违反北极星，否决。

**选定：方案 B。** 谓词与流程的统一靠内核包达成，物理结构以最小侵入对齐；不引入总表 JOIN 税。方案 A 在未来确有跨类型统一索引需求时仍可演进，本 ADR 不关门。

## 三、目标形态（统一契约）

### 1. 列契约（每个资产表一致）

```text
owner_id            uuid NOT NULL              -- 一切资产必有属主
visibility          varchar(16) NOT NULL        -- 'private' | 'public'，仅此二值
published_version_id uuid NULL                  -- 版本化资产专有：指向各自 version 表
forked_from_id      uuid NULL                   -- 血缘：上游同类资产 id
forked_from_version_id uuid NULL                -- 版本化资产专有：fork 时的上游版本帧
created_by          uuid NOT NULL               -- 纯审计字段，不参与任何鉴权
```

### 2. 语义铁律

- **builtin = public + 平台账户持有**：新建平台系统账户（`platform@codescalpel.local`），所有内置资产 `owner_id` 指向它。**废除 `owner_id NULL` 表示 builtin 的语义**；DiagramSet 的 `source_kind` 降级为纯来源标记（builtin/user/ai_generated），不再参与任何可见性判定。
- **public ⟺ 可被社区看见**；版本化资产（Document、DiagramSet、DocumentTemplate、DiagramTemplate）的 public 必须伴随 `published_version_id` 非空（快照发布，Model Y）：公开内容 = 冻结帧，latest 可为领先草稿。非版本化资产（Project、Routine、Skill 第一期）visibility 即开关。
- **范式获得草稿隔离**：DocumentTemplate / DiagramTemplate 补 `published_version_id`（指向各自 versions 表），消除"编辑即全网可见"债。`default_version_id` 保留为编辑态指针，与发布态指针分离。
- **Document owner 直挂**：`documents` 表新增 `owner_id` + `visibility`，鉴权一律走本表，**不再 JOIN collection**；DocumentCollection 降级为纯组织层（文件夹），其 `visibility` 列删除。`created_by` 全表退位为审计字段。
- **fork 统一**：字段统一命名 `forked_from_id`（版本化的加 `forked_from_version_id`）；拷贝内容 = 上游 published 帧；幂等约束统一为「同一 owner 对同一上游仅一份活跃 fork」（对齐现有 DiagramTemplate 实现）；CopySkill 改造为标准 fork（记血缘）；Routine fork 接通同一内核。
- **Routine `user_id` 改名 `owner_id`**，消除命名孤例。

### 3. `pkg/assets` 内核

- `Scope`：统一查询谓词构造器——`Own(userID)` / `Public()` / `Visible(userID)`（own ∪ public），输出 GORM 条件；Market、@ 引用、资产模块列表全部改用，删除各处手写谓词（含现有 `access.VisibleScope` 并入）。
- `Publish/Unpublish`：版本化与开关式两个范型实现；publish 校验 owner、冻结快照、置指针；unpublish 清指针置 private。
- `Fork`：通用流程（校验上游 public → 幂等检查 → 拷贝 published 帧 → 写血缘 → owner=fork 者）；各类型注入"拷贝什么"的回调。

## 四、迁移与回滚（P 级要求）

### 迁移步骤（一次性，启动时 bootstrap 串行执行，每步幂等）

1. 建平台账户（不存在则建，固定 email 作幂等键）。
2. 各表 `owner_id IS NULL` → 平台账户 id；随后加 NOT NULL 约束。
3. `documents` 增列 `owner_id`/`visibility`，回填：`owner_id = collection.owner_id`（collection 缺失时 fallback `created_by`）；`visibility` 按「published_revision_id 非空 → public，否则 private」回填；`document_collections.visibility` 删除。
4. DiagramSet：增 `visibility` 列，回填 `public = (source_kind='builtin' OR published_version_no IS NOT NULL)`；`published_version_no`(int) → `published_version_id`(uuid)（按 version_no 查 versions 表映射）；旧列删除。
5. 范式两表：增 `published_version_id`，回填 = 当前 `default_version_id`（现状"发布即 latest"的忠实快照，不改变既有公开内容）。
6. Routine：`user_id` 改名 `owner_id`；fork 字段改名 `forked_from_id`。
7. Skill：fork 血缘列补齐（存量 Copy 副本血缘不可考，留 NULL 如实记录）。

### 回滚与安全

- 迁移前 `pg_dump` 全量备份（脚本化，落 commands.md）；迁移在事务内分表执行，任一步失败即该表回滚并中止启动（fail-closed，不带病服务）。
- **对等断言**（迁移脚本内置，失败即回滚）：每表迁移前后行数相等；迁移前"公开集合"（按旧谓词）与迁移后"公开集合"（按新谓词）的 id 集合逐表相等；Market 各 tab 计数前后一致。
- 无线上用户，不需灰度/分批；但 live 主栈数据（demo 资产、历次任务产物）必须完整保留——对等断言即其保证。

### 监控观察点（上线后）

- Market / 资产模块各列表接口 4xx/5xx 与返回计数；fork / publish 操作成功率；启动日志中迁移各步耗时与断言结果。

## 五、影响范围

- 模型层：internal/models 八个实体 + 两个 versions 表。
- 服务层：market / diagramset / doccollection / doccreation / diagramparadigm / skill(agent session) / routine 的全部 owner/visibility/publish/fork 查询改走 `pkg/assets`。
- 前端：资产列表 / Market / 发布与 fork 按钮的字段适配（`source_kind` 判定移除、document visibility 直读）。
- 不动：Space 文件继承 codeset 可见性的规则（ADR 0013）、协作 ACL 层（DocumentCollaborator）、IR/图谱侧。

## 六、实施切片（执行单另出，遵循概设 M0 模式）

S1 平台账户 + owner NOT NULL 收敛 → S2 Document owner/visibility 直挂 + collection 降级 → S3 DiagramSet 可见性重建（source_kind 退位）→ S4 范式快照发布 → S5 fork 统一（含 CopySkill 改造、Routine 接通）→ S6 `pkg/assets` Scope 收敛全部查询谓词 + 删旧谓词。每片独立 commit + 对等验证；S1–S5 含各自迁移步骤。

## 七、后续不在本 ADR 范围

- Skill 版本化（快照发布升级）——待 Skill 出现版本表需求时另立 ADR。
- 方案 A（物理总表）演进、跨类型统一搜索索引。
- Market 侧 Reference（借用指针）的生命周期管理增强。
