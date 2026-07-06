# 04 部署与验证

- **task-id**：202607052120-authz-choke-point

## 单元与构建

| 项 | 结果 |
| --- | --- |
| `pkg/authz` 穷举单测（owner 等价 / IDOR 拒绝 / public-read / collaborator 角色 / nil-zero fail-closed） | 全绿（组长实现） |
| `go build ./...` + `go vet ./pkg/api/... ./pkg/authz` | 通过 |
| `go test ./pkg/authz/... ./pkg/api/...`（真实环境，含 codex 沙箱跑不了的 pkg/api/project httptest） | 23 包全绿 |

## 组长逐行 review（安全红线，23/23 全过）

- **19 处拒绝分支**：全部 `if !authz.Can(...)` 极性正确；owner 变量逐一比对（d/project/locked/row/rootItem/fromItem/item/ds/t/template）；原错误返回原样保留——含各模块语义变体（ErrNotAuthorized / ErrNotFound 隐藏存在性 / ErrDiagramSetNotOwned / ErrArtifactNotAuthorized / ErrGenerationNotAuthorized）；space/service.go:1404 的 `write &&` 前置条件保留；
- **4 处正向 bool**：无 `!`，`t != nil` / `template != nil` 短路守卫全部保留；
- **binding_service.go:297 资源间一致性检查**（`t.OwnerID != d.OwnerID`）确认未误转；
- 残留用户授权裸比较（`!= userID` / `== userID`）grep 清零。

## 部署与 live IDOR 探针（症状级，真实部署端点实测）

- 非所有者 B 访问 A 的 `GET /api/v1/projects/{A的project}/graph`（graph/service.go:920 收敛点）→ **403**；
- 所有者 A 同路径 → **200**。
- 收敛后 authz.Can 在生产端点正确判定 owner 授权，越权被拒、所有者放行。
