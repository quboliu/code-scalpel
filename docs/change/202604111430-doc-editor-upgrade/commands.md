# 命令与工具记录

## 文档信息

- Task ID: 202604111430-doc-editor-upgrade
- 日期: 2026-04-11

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `npm install @tiptap/react @tiptap/pm @tiptap/starter-kit ...` | 安装 Tiptap 全套依赖（23个包） | ✅ 79 packages added |
| 2 | `go build ./...` | Phase 1 Go 编译验证 | ✅ 通过 |
| 3 | `npx tsc --noEmit` | TypeScript 类型检查（发现 Tiptap v3 API 变更） | ❌ → 修复后 ✅ |
| 4 | `npm run build` | Phase 1 Next.js 完整构建 | ✅ 通过 |
| 5 | `git commit + push` | Phase 1 提交推送 | ✅ f2b26ec |
| 6 | `go build ./...` | Phase 2 Go 编译（doclink 包） | ✅ 通过 |
| 7 | `npx tsc --noEmit` | Phase 2 TypeScript 检查 | ✅ 零错误 |
| 8 | `npm run build` | Phase 2 Next.js 构建 | ✅ 通过 |
| 9 | `git commit + push` | Phase 2 提交推送 | ✅ e214971 |
| 10 | `go build ./...` | Phase 3 Go 编译（codeset 扩展） | ✅ 通过 |
| 11 | `npx tsc --noEmit` | Phase 3 TypeScript 检查 | ✅ 零错误 |
| 12 | `git commit + push` | Phase 3 提交推送 | ✅ 73b487d |
| 13 | `go build ./...` | Phase 4 Go 编译（extraction 包） | ✅ 通过 |
| 14 | `npx tsc --noEmit` | Phase 4 TypeScript 检查 | ✅ 零错误 |
| 15 | `npm run build` | Phase 4 Next.js 构建 | ✅ 通过 |
| 16 | `git commit + push` | Phase 4 提交推送 | ✅ 18a9f32 |
| 17 | `make build-server` | 重建 server 二进制 | ✅ 通过 |
| 18 | `docker compose build server` | 重建 server Docker 镜像 | ✅ Built |
| 19 | `docker compose build frontend` | 重建 frontend Docker 镜像 | ✅ Built |
| 20 | `docker compose up -d server frontend` | 重启容器 | ✅ Recreated + Started |
| 21 | `docker logs codescalpel-server` | 检查服务启动日志 | ✅ AutoMigrate 建表成功 |
| 22 | `curl /templates/search` | API 端点验证 | ✅ 返回搜索结果 |
| 23 | `curl POST /templates/:id/versions` | content_json 写入验证 | ✅ 正确存储返回 |
| 24 | `curl /templates/:id/links/*` | 双链 API 验证 | ✅ 正常返回 |
| 25 | `curl /templates/link-graph` | 图谱 API 验证 | ✅ 返回节点 |
| 26 | `curl /templates/:id/extractions` | 提取 API 验证 | ✅ 正常返回 |
| 27 | `curl http://localhost:3000/doc-templates/*` | 前端页面访问 | ✅ HTTP 200 |
