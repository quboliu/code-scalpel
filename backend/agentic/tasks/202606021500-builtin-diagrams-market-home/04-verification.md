# 04 部署与验证

task: 202606021500-builtin-diagrams-market-home

## 构建

- `go build ./pkg/api/market/` → OK
- 前端 `tsc --noEmit`：market/page、diagram-sets/page 无错误
- `docker compose build server` → `code-scalpel-server:latest` Built
- `docker compose build frontend` → `code-scalpel:latest` Built

## 部署（live 栈 project=deployments）

- `docker compose up -d --no-deps server frontend` → 仅 recreate server + frontend，未触碰 DB/卷。

## 症状级验证（真实 live endpoint，非模拟）

| 项 | 期望 | 实测 |
| --- | --- | --- |
| `GET /market/assets?type=diagram` | 恢复为 141 | **total=141** ✓ |
| `GET /market/assets?type=all` | 含 141 图 + 其它 | total=170 ✓ |
| `GET /diagrams?scope=mine` | 仍 owner-scoped | total=0 ✓（未回退） |
| 数据完整性 | 141 图 / 45 文不变 | 141 / 45 ✓ |

## 前端 puppeteer 验证（注入 token，0 console error）

- `/market?type=diagram`：0 error；"Showing 24 of 141"；Diagram 卡 + Fork 按钮渲染；
  `?type=diagram` 深链自动选中 Diagrams 分类 ✓
- `/diagram-sets`：0 error；空态显示新引导文案「You have no diagrams yet … platform sample
  library now lives in the Market」+「Browse Market」「New diagram」按钮 ✓

## 已知遗留（非本任务范围）

- Market 筛选条 `market.assets.type.diagram_paradigm` 仍显示原始 i18n key（既有 follow-up）。
