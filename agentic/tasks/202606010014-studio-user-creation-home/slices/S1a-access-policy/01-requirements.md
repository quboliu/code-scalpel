# 01 需求分析

## 文档信息

- Task ID: 202606010203-diagramset-access-policy
- 需求标题: DiagramSet 统一访问控制与跨用户 IDOR 修复（S1a）
- 日期: 2026-06-01
- 负责人: Codex
- 关联设计: `docs/adr/0010-studio-user-creation-home.md`；`agentic/tasks/202606010014-studio-user-creation-home/03-design.md`

## 1. 需求背景

Studio 设计把用户创作物默认收敛为私有，公共库只应显示明确公共的内容。当前 `DiagramSet` 在进入 Studio 前已存在跨用户 IDOR：部分读写路径仅按 `id` 查询，未校验 owner，私有化后会扩大为高风险访问控制漏洞。

## 2. 目标与非目标

### 2.1 目标

- 在 `pkg/api/diagramset` 抽出集中 access scope：`owner`、`public`、`visible`。
- S1a 临时公共定义为 `source_kind = 'builtin'`；预留 S1b 扩展为 `builtin OR published_version_no IS NOT NULL` 的接缝。
- 读路径按 `visible = owner ∪ public` 收口。
- 写路径按 `owner` 收口，跨用户访问返回 `ErrNotFound`，不泄漏资源存在性。
- builtin 图集对全用户可读，但更新、删除、创建版本、重建索引等写操作仍返回 `ErrBuiltinReadOnly`。
- handler 层把当前登录用户 `userID` 透传到 service。
- 增加 service 层回归测试覆盖跨用户 Get/Update/Delete、builtin 读取、owner 自读自改自删。

### 2.2 非目标

- 不实现 `published_version_no`、`published_revision_id` 或公共读 JOIN 已发布快照；这些属于 S1b。
- 不修改 Document、doccollection、前端 `web/`。
- 不修改 schema / migration / 配置。
- 不运行 Docker、compose 或 live stack。

## 3. 用户故事

1. 作为用户 A，我希望自己的私有图集不会被用户 B 读取，以便我的草稿内容不会泄漏。
2. 作为用户 A，我希望自己的私有图集不会被用户 B 更新或删除，以便创作资产不会被越权破坏。
3. 作为任意登录用户，我希望仍能读取 builtin 图集模板，以便公共模板库不受私有化影响。
4. 作为维护者，我希望访问控制规则集中定义，以便 S1b 扩展 published 可见性时只改一处策略。

## 4. 输入与输出

### 4.1 输入

- HTTP 输入: `/diagrams`、`/diagrams/:id`、`/diagrams/search`、`/diagrams/:id/versions`、`/diagrams/:id/reindex` 等现有请求。
- 系统输入: auth middleware 写入 gin context 的 `userID`。
- 数据输入: `diagram_sets.owner_id`、`diagram_sets.source_kind`。

### 4.2 输出

- 跨用户私有读写返回 `ErrNotFound`，handler 维持现有 404 映射。
- builtin 写操作返回 `ErrBuiltinReadOnly`，handler 维持现有 forbidden 映射。
- visible 范围内的 diagram set / version / search 结果正常返回。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api/diagramset`: service、versions service、handler、versions handler、service tests。
- 必要的 Go 编译适配点：引用 diagramset service 的 drawchat / drawtools / doccreation 调用点，仅传递 user scope，不改变业务范围。

### 5.2 涉及接口

- HTTP 路径不新增、不删除。
- Go service 方法签名增加 `userID uuid.UUID`。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 不加列、不改 migration。
- 查询条件使用现有 `owner_id` 与 `source_kind`。

### 5.5 涉及部署/运维

- 无部署脚本变更；本地只跑 Go build/test。

## 6. 约束条件

- 只做 S1a；不提前做 published 指针或公共快照。
- 只改 Go 代码及本任务必需交付文档。
- 禁止 Docker / compose / 网络访问。
- `go build ./...` 与 `go test ./pkg/api/diagramset/...` 必须通过。
- 跨用户访问优先返回 `ErrNotFound`，不返回显式 forbidden。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| thumbnail 代理无 Bearer 鉴权 | 私有缩略图若继续无条件读取会泄漏 | 高 | unauth 路径以 `uuid.Nil` 进入 visible scope，只允许 S1a public（builtin） |
| 外部 Go 调用点缺 userID | 编译失败或不小心放宽访问 | 中 | 编译驱动逐一适配；没有用户上下文的后台工具降级为 public-only |
| 查询条件散落 | S1b 扩展易漏 | 中 | 抽 `visibleScopeWhere` / owner helper 集中表达 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 跨用户读取私有图受阻 | 用户 B `Get` 用户 A 私有图返回 `ErrNotFound` | 1 |
| AC-2 | 跨用户写私有图受阻 | 用户 B `Update` / `Delete` 用户 A 私有图返回 `ErrNotFound` | 2 |
| AC-3 | builtin 可读不可写 | 任意用户可 `Get` builtin；写路径仍 `ErrBuiltinReadOnly` | 3 |
| AC-4 | owner 自己可读写 | owner 可 `Get` / `Update` / `Delete` 自己的 user 图 | 1,2 |
| AC-5 | 构建与测试通过 | `go test ./pkg/api/diagramset/...` 与 `go build ./...` 通过 | 4 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: thumbnail 私有 owner 读取因现有 Bearer-only auth 与 `<img>` 限制，本片先安全收窄为 public-only；后续如需私有缩略图展示，应另做签名 URL 或 cookie/代理方案。
- 是否存在阻塞: 无。
