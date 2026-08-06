# 01 需求分析 —— profile-card 后端收口（聚合排除 + 接入拒绝 + 清库）

- task-id: `202606050852-profile-card-backend-purge-exclude`
- 级别：P（后端服务行为 + 数据删除迁移）
- 触发来源：承接 `202606050500`（前端隐藏 profile-card）的 follow-up；用户「同意，补上吧」——要后端层面彻底禁止 profile-card 聚合/接入，并清掉已接入的脏文档行。

## 背景

`202606050500` 仅前端隐藏 profile-card（中/英）。后端 `space.ListMyFiles` 仍聚合它们，`PromoteFile` 仍可接入，且 DB 里已有早期接入的脏 Document 行（实测 5 行）。

## 目标

1. `ListMyFiles` 跨项目聚合**排除** `profile-card.md` / `profile-card.en.md`（count + data 两条查询）。
2. `PromoteFile` **拒绝**接入 profile-card（防御，返回 ErrUnsupportedContent）。
3. 启动迁移 `PurgeProfileCardDocuments` **硬删**已接入的画像卡脏文档（限定 `source_space_item_id IS NOT NULL AND title IN (profile-card.md, profile-card.en.md)`，不误伤手建同名文档）。

## 非目标 / 约束

- 不动 profile-card 生成逻辑本身（codeset 画像功能保留，只是不进 Document Library）。
- 前端 visible 过滤保留作防御（冗余但无害）。

## 验收

- 真实 API：ListMyFiles markdown 不含 profile-card；promote profile-card → 4xx；启动后脏文档行=0。
- go build 通过；server 重启迁移日志含删除行数；live 页仍干净（11 卡、0 profile-card、0 首字母封面）。
