# 02 - 现状分析

## 文档信息

- Task ID: 202605231103-space-module-acceptance-test
- 日期：2026-05-23

## 1. Space 模块的运行时形态

### 1.1 部署

| 容器 | 端口 | 镜像 | 状态 |
|---|---|---|---|
| codescalpel-frontend | 3000 | code-scalpel:latest（main HEAD `4169fd4`） | Up |
| codescalpel-server | 8080 | code-scalpel-server:latest | Up |
| codescalpel-postgres | 5433 | pgvector/pgvector:pg16 | Healthy |
| codescalpel-minio | 9000 | minio | Healthy |
| codescalpel-neo4j | 7474 | neo4j:5 | Healthy |

凭证：`admin@codescalpel.local / Admin123456!`（开发环境默认）。已确认 `POST /api/v1/auth/login` 可拿到 JWT。

### 1.2 后端 API 全貌（`pkg/api/space/handler.go`）

| 端点 | 方法 | 处理函数 | 关键参数 |
|---|---|---|---|
| `/api/v1/codesets/:id/space/tree` | GET | GetTree | - |
| `/api/v1/codesets/:id/space/content` | GET | GetContent | `path` |
| `/api/v1/codesets/:id/space/content` | PUT | UpdateContent | `path, content, expected_revision_id` |
| `/api/v1/codesets/:id/space/items` | POST | CreateItem | `path, item_type=(file/dir), content?` |
| `/api/v1/codesets/:id/space/upload` | POST | UploadFile | multipart: `file, path` |
| `/api/v1/codesets/:id/space/items` | DELETE | DeleteItem | `path, expected_revision_id?` |
| `/api/v1/codesets/:id/space/items/rename` | POST | RenameItem | `old_path, new_path, expected_revision_id?` |
| `/api/v1/codesets/:id/space/items/:itemId/revisions` | GET | ListRevisions | - |
| `/api/v1/codesets/:id/space/profile-card` | GET | GetProfileCard | `lang?` |
| `/api/v1/codesets/:id/space/profile-card/status` | GET | GetProfileStatus | - |

### 1.3 file kind 推断（`pkg/api/space/service.go:902 inferFileKind`）

| Ext | FileKind |
|---|---|
| `.md`, `.markdown` | markdown |
| `.csv` | csv |
| `.dot`, `.gv` | graphviz |
| `.drawio` | drawio |
| `.excalidraw` | excalidraw |
| `.d2` | d2 |
| `.png` | image |
| `.jpg`, `.jpeg` | image |
| `.svg` | svg |
| 其它 | unknown |

### 1.4 前端 editor 路由（`_components/editors/`）

| Editor | FileKind | 模式 |
|---|---|---|
| MarkdownEditor | markdown | `split` \| `live` \| `read` |
| CsvEditor | csv | `text` \| `grid`（500 行虚拟化截断） |
| DiagramEditor | graphviz / drawio / excalidraw / d2 | （内部按 kind 切引擎） |
| ImageViewer | image / svg | 只读查看，SSR hydration guard |

### 1.5 现有自动化测试

| 测试 | 范围 | 状态 |
|---|---|---|
| `web/app/src/__tests__/space/markdown-roundtrip.test.ts` | markdown ↔ Slate 序列化 9 case | ✅ 通过 |
| `web/app/src/__tests__/space/markdown-live-render.test.tsx` | Live 模式 13 个真语义标签 | ✅ 通过 |
| `pkg/api/space/service_test.go` | service 层 9 个 case（cleanPath / inferFileKind / subtree / sqlmock） | ✅ 通过 |

**覆盖盲区**：

- 自动化层只覆盖 markdown ↔ Slate + service 单元；**没有端到端 API 测试**
- 4 个 editor 中除 MarkdownEditor 都没有渲染测试
- 9 种 file kind 中 graphviz / drawio / excalidraw / d2 / image / svg 完全没有自动化覆盖

## 2. 可复用素材

| 类型 | 路径 | 复用方式 |
|---|---|---|
| markdown | 现有 codeset 中 `profile-card.md` | 已通过手动测试，作为对照基线 |
| csv | `example/output/callgraph.csv` | gin callgraph 真实输出，约 N 行 |
| svg | `web/app/public/skill-covers/*.svg`（8 个）+ `favicon.svg` | 视觉风格统一 |
| d2 | `internal/bootstrap/templates/d2/*.d2`（30+ 个） | 真实 d2 图源 |

## 3. 缺失素材

- drawio / excalidraw / png / jpg：仓库内**完全没有**对应素材；需要现场造（drawio MCP / 网络资源 / 截图）
- graphviz：仓库无 `.dot` / `.gv` 文件；可手工造 2-3 个

## 4. 关键代码路径

- 创建文件 → `Handler.CreateItem` → `Service.CreateItem` → `inferFileKind` → `createRevision`
- 上传 → `Handler.UploadFile` → `Service.UploadFile` → `inferFileKind` → MinIO 存储
- 读取 → `Service.GetContent` → 区分文本/二进制（基于 file_kind 和 mime）
- 子树删除级联（B1 修复项）→ `Service.DeleteItem` → `cascadeSoftDeleteRevisions`
- 重命名子树（rework round 1）→ `Service.RenameItem` → `findSubtreeItemsByPath`

## 5. 与本次需求相关的潜在不确定项

| 不确定项 | 验证策略 |
|---|---|
| 上传图片是否走 MinIO presigned URL 还是入 DB？ | 看 `Service.UploadFile` 实现 + curl 一次看 response 字段 |
| 空 drawio 的 defaultSource 实际是什么内容？ | 创建空 .drawio + 立即 GET /content，看返回值 |
| graphviz / dot 在 UI 是否真有 DiagramEditor 入口？ | 在 3000 上手动点开看 |
| excalidraw 序列化格式（标准 JSON 还是项目自定义）？ | 看前端 ExcalidrawEditor 的 serialize 逻辑（B6 是个未闭项） |
| profile-card 接口在测试中怎么 reset？ | 看是否有 reset API；没有就跳过 |

## 6. 上下游影响

- **不影响其它模块**：测试动作隔离在 Space API 范围内，不调用 draw / analysis / ki 等模块
- **可能新建一个 codeset**：`space-acceptance` codeset 用作测试容器，跑完保留作为回归基线（不删）
- **生产数据隔离**：测试 codeset 与现有 gin codeset 完全独立，互不污染
