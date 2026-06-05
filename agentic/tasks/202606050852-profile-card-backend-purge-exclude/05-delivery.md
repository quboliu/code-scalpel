# 05 交付总结与闭环

## 任务

承接 202606050500 的 follow-up（用户「同意，补上吧」）：后端彻底收口 profile-card —— 不聚合、不可接入、清掉已接入脏文档。

## 变更

- `pkg/api/space/service.go`：包级 `profileCardFileNames` + `isProfileCardFileName`；`ListMyFiles` count+data 两查询排除 profile-card；`PromoteFile` 拒绝接入 profile-card（ErrUnsupportedContent）。
- `internal/bootstrap/migrate_purge_profile_card_documents.go`（新增）：`PurgeProfileCardDocuments` 硬删已接入画像卡脏文档（source 非空 + 标题精确双限定，幂等）。
- `cmd/server/main.go`：注册该迁移。

## 闭环验收（真实数据）

- ✅ server 启动迁移日志 `removed ... rows=5`；脏文档 16→11、profile-card 接入行=0。
- ✅ ListMyFiles markdown 不含 profile-card（total 1，profile-card 0）。
- ✅ promote 真实 profile-card item → HTTP 400 拒绝。
- ✅ live 页：11 卡、0 profile-card、0 首字母封面、console error=0。
- ✅ go build / docker build / next（前端未改）通过。

## 风险/回滚（P 级）

硬删数据但 WHERE 双限定只命中误接入画像卡（不误伤手建文档），无 FK 孤儿；幂等。`git revert` + 镜像回滚恢复代码；已删脏数据不可逆（即目标）。监控：迁移行数、ListMyFiles/promote 行为、profile-card 接入行恒 0。

## 状态

已闭环。profile-card 前后端全链路收口完成（前端隐藏 202606050500 + 后端排除/拒绝/清库 本任务）。
