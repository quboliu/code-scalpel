# 01 需求分析 — drawv3-smoke seed overhaul（bootstrap + MinIO + gin 样例）

## 文档信息

- Task ID: `202605181059-deploy-seed-overhaul`
- 级别: **P 级**（部署脚本变更 + bootstrap seed 逻辑变更，影响所有未来新部署）
- 创建日期: 2026-05-18

## 一、需求背景

用户提出长期规则：**任何新部署 code-scalpel 都应该默认包含完整样例数据**（mermaid/d2/graphviz/plantuml 图源、markdown 文档、go-gin 真实代码项目），让手动测试不必从空状态起步。

实地调研发现 3 个真实差距，不是「配置没填」而是「代码本身有断裂」：

| # | 现象 | 根因（一手代码证据）|
| --- | --- | --- |
| **G1** | `internal/bootstrap/templates/` 下 77 d2 + 38 graphviz + 20 mermaid + 2 plantuml + 10 markdown + 10 markdown_examples 全部「躺在 repo 不入库」 | `seed_templates.go:106-117` 注释「Diagram templates no longer seeded ... migrated to per-user default document collection ... See MigrateDiagramTemplatesToCollections」—— **该函数全仓 grep 找不到定义**，是占位 TODO |
| **G2** | markdown templates 也未入库 | `EnsureSystemTemplates` 注释停止 seed，链下游 `MigrateDocTemplatesToCollections` query `kind='document'` 的 templates 表得到空集 → 空跑（chicken-and-egg） |
| **G3** | gin 等真实项目无法 Codesets 上传 | `pkg/api/upload/service.go` 走 S3 presigned URL，`drawv3-smoke` compose 里 4 个 `MINIO_*` 全设为空覆盖 default → `s3Client.NewClient` 失败 → 后端 nil 优雅降级 → upload 永远不可用 |

DB 实测：

```
diagram_sets: 6 builtin（每引擎 1） + 3 用户测试
templates: 0
documents: 0
projects: 0
```

## 二、目标与非目标

### 目标

1. **G1 修复**：把 `templates/{mermaid,d2,graphviz,plantuml}/*` 所有样例文件入库 — 每个文件 fenced 进 markdown 形成 1 个 document 行（kind='document'，归到 demo admin 的默认 collection）
2. **G2 修复**：把 `templates/markdown/*` + `templates/markdown_examples/*` 配对入库（framework + example）— 用现有 `DocTemplateRegistry` 的元数据
3. **G3 修复**：drawv3-smoke compose 加 `minio` 服务 + 让 server 拿到有效的 `MINIO_*` env → upload 路径可工作
4. **新增样例脚本**：`scripts/seed-gin-codeset.sh`（或 .mjs）— git shallow clone gin-gonic/gin → zip → 5 步 upload 流程 → POST analyze
5. **memory 升级**：`feedback_deploy_default_sample` 标注「已自动化，不需手动操作」
6. **验证**：reset DB + rebuild + up -d 一遍跑后，预期 `documents ≥ 150`、`diagram_sets ≥ 6`、`projects = 1`（gin）

### 非目标

- 不动 light/dark mode、不动 Draw V3 任何视觉
- 不引入新依赖（minio docker image 是部署侧的）
- 不实装「git_url 直接拉取」（service.go:65-67 当前 ErrUnsupportedSource，留后续）
- 不做 documents 全文搜索 indexer 测试（embedding 异步，best-effort）
- 不动 codesets 模块前端 UI

## 三、输入输出

- 输入：repo 现状 templates/ 文件 + 现有 bootstrap 代码 + upload 接口 + cmd/server/main.go
- 输出：
  - compose 加 minio 服务（一段 yaml）
  - bootstrap 1 个新文件 `migrate_diagram_templates.go` + 修 `seed_templates.go`
  - scripts/seed-gin-codeset.sh 新建
  - 5 份交付文档 + commit + push

## 四、影响范围

| 范围 | 影响 |
| --- | --- |
| **后端 bootstrap** | 新增 1 函数 + 调整调用链（被 main.go 调用）|
| **后端镜像** | rebuild |
| **deploy compose** | 加 minio 服务 + 调 env |
| **DB schema** | ❌ 不变 |
| **DB 数据** | seed 量从 7 行 → 150+ documents + 1 project（用户 reset DB 后自动生效）|
| **API 行为** | upload 路径从「nil 降级」→「正常工作」|
| **frontend** | ❌ 不变 |
| **未来新部署** | 自动包含全量样例（实现「默认存在」语义）|

## 五、约束条件

- 必须保留现有 `EnsureSystemDiagrams` 6 个 builtin（确保 /draw 模板库 modal 仍有内置示例可选；那是 diagram_sets 表，与 documents 表互不影响）
- `MigrateDocTemplatesToCollections` 当前迁移逻辑保持兼容（如果以后又恢复 templates 表 seed，新代码不能干扰）
- 新增的 documents 必须归到 demo admin 的默认 collection（与 frontend `/documents` 入口一致）
- 同名 doc 不能重复入库（idempotent；slug 或 title-engine 去重）
- compose 加 minio 不能破坏现有 4 服务（postgres / plantuml / server / frontend）的健康检查与依赖关系
- gin 上传走 zip_upload 而非 git_url（后者后端未实装）

## 六、风险点

- **bootstrap 跑失败 server 起不来**：现有 seed 路径用 slog.Warn 非 fatal，新增也应保持非 fatal —— 失败只警告，不阻塞服务启动
- **DB volume 重置后用户已有数据丢**：本任务建议「reset DB」做一次干净 seed 验证，但用户已 commit 的 3 个测试 saveas-puppeteer-xxx 会消失（用户已知，不阻塞）
- **MinIO 容器拉取镜像耗时**：第一次 docker pull minio/minio 几百 MB，可能慢；预案：直接告知用户耐心等
- **gin 仓库巨大**：full clone 几十 MB；用 shallow clone (`--depth=1`) 缩到 5MB 左右
- **S3 PUT 上传后 server analyze**：analyze 是 code_analysis job 异步，可能依赖 sandbox（参考 SandboxConfig），如果跑不动只会停在 pending，不阻塞 codesets 列表可见

## 七、验收标准

| ID | 描述 | 证据 |
| --- | --- | --- |
| **E1** | compose 起后 5 容器 Up（含 minio）| `docker ps \| grep drawv3` |
| **E2** | MinIO console 可访问 `http://localhost:9001` | curl 200 或浏览器 |
| **E3** | bootstrap 跑完后 documents ≥ 150 行（mermaid+d2+graphviz+plantuml+markdown 全入库）| `SELECT COUNT(*) FROM documents WHERE created_by = <admin uuid>` |
| **E4** | DB 中可按 engine 关键字找到样例（如 `WHERE markdown LIKE '%```mermaid%' COUNT >= 20`）| SQL |
| **E5** | seed-gin 脚本一次跑通：POST projects + presigned URL + PUT zip + upload-complete + analyze 全 200/201 | 脚本输出 |
| **E6** | `/codesets` UI 列表能看到 gin 项目（status 任意）| screenshot |
| **E7** | demo admin 登录后 `/documents` 列表显示 150+ 行 | screenshot |
| **E8** | smoke 31 + 8 项原 Draw V3 + saveas 全绿不退化 | results.json |
| **E9** | memory `feedback_deploy_default_sample` 已更新「已自动化」 | git diff |
| **E10** | 5 份文档 + commit + push | git log |
