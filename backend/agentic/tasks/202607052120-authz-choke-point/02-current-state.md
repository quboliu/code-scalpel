# 02 现状分析

- **task-id**：202607052120-authz-choke-point

## 收敛面（23 个显式 owner 比较授权点）

**19 个 `X.OwnerID != userID`**（拒绝分支，`return ErrNotAuthorized`）：
- diagramparadigm/binding_service.go:88；space/upload_presigned.go:179；job/service.go:80；artifact/service.go:1194；space/service.go:584/741/793/884/1258/1403；diagramset/service.go:141；diagramset/publish_service.go:30/79；graph/service.go:920；diagramset/versions_service.go:123；generation/service.go:390；codeannotation/service.go:181；upload/service.go:57/89。

**4 个 `X.OwnerID == userID`**（正向 bool，多为 helper）：
- diagramparadigm/service.go:83 `return t != nil && t.OwnerID == userID`；diagramset/service.go:114 `return row.OwnerID == userID`；generation/service.go:427 `if ds.OwnerID == userID {`；doccreation/paradigm_queries.go:59 `return template != nil && template.OwnerID == userID`。

**须跳过（资源间一致性，非用户授权）**：diagramparadigm/binding_service.go:296 `t.OwnerID != d.OwnerID`。

## 关键事实

- 每模块自有 `ErrNotAuthorized = errors.New(...)` 哨兵（job/space/project/graph/files/codeannotation/upload…）——**保留不动**，只换比较；
- `OwnerID` 与 `userID` 均 `uuid.UUID`；userID 来自 `middleware.GetUserID(c)`；
- 收敛后各站点仍 `return ErrNotAuthorized`（或原 bool），API 错误映射不变；
- action 对 owner-only（`authz.Owned`）资源不影响结果（owner==subject 恒判），故统一用 `ActionWrite` 收敛即行为逐字等价；精确 action 待 public/collaborator 策略接入时再细化。
