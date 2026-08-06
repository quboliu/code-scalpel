# 03 方案设计

task: 202606021500-builtin-diagrams-market-home

## 候选方案

- **A（采纳）**：Market `listPublicDiagrams` 纳入 builtin，谓词改为与 `publicScopeWhere` 一致 `(source_kind='builtin' OR published_version_no IS NOT NULL)`。builtin 作为「平台账户持有的 public 资产」上架 Market。+ `/diagram-sets` 空态引导去 Market。
- B：`/diagram-sets` 重新展示 builtin（回退 scope=mine）。否决——违背 ADR 0013 R2「公共浏览移到 Market、/diagram-sets=我的资产」，是设计回退。
- C：给 builtin 批量赋平台 owner_id 并发布。否决——改数据成本高，且 builtin 本就用 `source_kind` 表达平台所有权，无需迁移；`published_version_no` 对 builtin 无意义。

A 最小、与已上线的 `/diagrams?scope=public` 谓词同构、符合北极星。

## 最终方案

### 变更点 1（后端，核心）

`pkg/api/market/service.go` `listPublicDiagrams`：

```go
// 改前
Where("source_kind = ?", models.DiagramSourceUser).
Where("published_version_no IS NOT NULL")

// 改后：与 diagramset.publicScopeWhere 同构——
// builtin（平台账户持有的 public 示例库）+ 用户已发布
Where("source_kind = ? OR published_version_no IS NOT NULL", models.DiagramSourceBuiltin)
```

注释同步更新：builtin = 平台 seed 的 public 示例库，按 ADR 0013 R2 上架 Market。

### 变更点 2（前端，体验）

`web/app/src/app/(dashboard)/diagram-sets/page.tsx` 图 Tab 空态：
由「没有匹配的图集」改为引导文案——示例图库已移至 Market，可去 Market 浏览/Fork，或「新建图」。

## 接口/数据结构变更

无。纯查询谓词 + 文案。

## 兼容性

- `scope=public`（draw library modal 等）不受影响（本就含 builtin）。
- `scope=mine`、default 不变。
- Market 其它类型谓词不动。

## 回滚

单 commit revert 即可（无 schema 变更、无数据迁移）。

## 验证方案

1. 隔离构建 server 镜像（`docker compose build`，复用 live 数据校验走 live recreate）。
2. live recreate server，校验：
   - `GET /market/assets?type=diagram` total=141。
   - `GET /diagrams?scope=mine` 仍为 owner-scoped。
   - 数据 141 图 / 45 文不变。
3. puppeteer 截 `/market`（diagram 筛选）与 `/diagram-sets`（空态引导）0 console error。
