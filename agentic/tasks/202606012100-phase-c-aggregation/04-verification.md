# 04 验证：Phase C1 — Article/Diagrams 自动汇聚 codeset Space 内容

## 构建验证

```
$ go build ./...
# 无输出，构建通过
```

## 单测验证

```
$ go test ./pkg/api/space/... -v -run TestListMyFiles
=== RUN   TestListMyFiles_OwnerIsolation
--- PASS: TestListMyFiles_OwnerIsolation (0.00s)
=== RUN   TestListMyFiles_KindFilter
--- PASS: TestListMyFiles_KindFilter (0.00s)
=== RUN   TestListMyFiles_CrossProject
--- PASS: TestListMyFiles_CrossProject (0.00s)
=== RUN   TestListMyFiles_SoftDeletedExcluded
--- PASS: TestListMyFiles_SoftDeletedExcluded (0.00s)
PASS
ok  github.com/quboliu/code-scalpel/backend/pkg/api/space 0.013s
```

全包测试：

```
$ go test ./pkg/api/space/...
ok  github.com/quboliu/code-scalpel/backend/pkg/api/space 0.013s
```

## TypeScript 验证

```
$ cd web/app && npx tsc --noEmit
# 无输出，类型检查通过
```

## Owner 隔离保证

`ListMyFiles` service 方法在 SQL 层强制 `psi.owner_id = ?`（caller 的 userID），同时 `psi.deleted_at IS NULL`（排软删除）。端点通过 `middleware.GetUserID(c)` 从 JWT 取 userID，攻击者无法伪造他人 userID。

单测 `TestListMyFiles_OwnerIsolation` 验证：用户 B 的文件不会出现在用户 A 的结果集中。
