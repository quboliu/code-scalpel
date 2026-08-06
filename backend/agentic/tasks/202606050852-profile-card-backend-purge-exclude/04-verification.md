# 04 部署与验证

## 构建

- `go build ./...`：OK（exit 0）。
- `docker compose build server`：Built，exit 0。
- `docker compose up -d server`：重启，迁移随启动执行。

## 迁移日志（真实 server 启动）

```
PurgeProfileCardDocuments: removed promoted profile-card documents  rows=5
```

## 真实 API 验证（打 live `localhost:8080`，非模拟）

| 检查 | 结果 |
| --- | --- |
| 启动前脏文档 | 5（total 16）|
| 启动后脏 profile-card 文档 | **0**（total 16→**11**）✓ |
| ListMyFiles `kinds=markdown` | total 1，其中 profile-card **0** ✓（保留的 1 篇为真实文章）|
| promote 一个真实 profile-card item（`b6a95079-…`） | **HTTP 400**（ErrUnsupportedContent 拒绝）✓ |

## 症状级前端（frontend-verify，1440px，数据已后端清理）

`FINAL: {cards:11, profileCard:0, letterCovers:0, source:"Built-in 11 From codeset 1"}`，CONSOLE_ERRORS=0。

## 结论

后端层面 profile-card 已彻底收口：不聚合、不可接入、脏文档清空；真实文章不受影响；前端页干净。
