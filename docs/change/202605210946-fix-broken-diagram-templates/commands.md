# 命令与工具记录

## 文档信息

- Task ID: 202605210946-fix-broken-diagram-templates
- 日期: 2026-05-21

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `psql ... where thumbnail_status='failed'` | 列出失败图清单 | ✅ 12 行（含 drawio/excalidraw） |
| 2 | `grep -rl '<图名>' --include=...` | 查内置图源是否在仓库 | ✅ 不在源码，来自 templates/ |
| 3 | 读 `migrate_diagram_templates.go` | 摸清 seed 机制与幂等策略 | ✅ insert-if-absent |
| 4 | `curl POST d2-renderer/render`（×7） | 探测 d2 坏图精确报错 | ✅ 定位 width/height、自环、tala-seeds、空内容 |
| 5 | `go run ./cmd/_gvprobe`（临时探针） | 探测 graphviz 报错与验证修复 | ✅ 定位 HTML label 问题 |
| 6 | `docker run minlag/mermaid-cli` | 探测 / 验证 mermaid 渲染 | ✅ |
| 7 | `curl` + ELK 头测试（×6） | 验证 ELK 布局可修复 d2 图 | ✅ 全部渲染成功 |
| 8 | `sed` / `printf` 批量修补 9 个模板文件 | 应用修复 | ✅ |
| 9 | `curl POST d2-renderer`（修补后 ×7） | 复验 d2 修复文件 | ✅ 7/7 出 SVG |
| 10 | `go build ./...` | 编译检查（含 embed 重打包） | ✅ 通过 |
| 11 | `docker compose build server` | 重建 server 镜像 | ✅ Built |
| 12 | `docker compose up -d server` | 重新部署 | ✅ |
| 13 | `psql`（stdin 模式 + `-v` + `:'src'`）×9 | 现网 DB 行 source 直更 | ✅ 9 行更新 |
| 14 | `psql group by thumbnail_status` | 核查重渲染结果 | ✅ 140 ready / 3 failed |
| 15 | `curl /api/v1/diagrams/:id/thumbnail` | 代理端点抽查 | ✅ 200 + SVG |

## 工具记录

- Docker / docker compose / docker run（渲染器探测、构建、部署）
- PostgreSQL `psql`
- `go build` / `go run`（临时 graphviz 探针，用后即删）
- `sed` / `printf`（模板文件修补）

## 调试纪律说明

按 CLAUDE.md「靠证据不靠猜测」：每张坏图都先经其引擎的服务端渲染器实测、
拿到精确报错再定位根因；修复方案（ELK 布局、HTML label 转义等）均先在
临时副本上经渲染器验证通过，再应用到模板文件并复验；最后以现网重渲染
`thumbnail_status` 转 `ready` + 代理端点 200 作症状级确认。
