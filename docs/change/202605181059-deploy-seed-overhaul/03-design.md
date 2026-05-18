# 03 方案设计 — drawv3-smoke seed overhaul

## 文档信息

- Task ID: `202605181059-deploy-seed-overhaul`
- 日期: 2026-05-18
- 级别: **P 级**

## 一、候选方案对比

| 维度 | 方案 A（推荐）| 方案 B | 方案 C |
| --- | --- | --- | --- |
| **diagram 样例** | 实装 `MigrateDiagramTemplatesToCollections` 把 `templates/{mermaid,d2,graphviz,plantuml}/*` walk + fenced markdown 入 documents | 恢复 `EnsureSystemTemplates` 全量 seed 到 templates 表 + 让 `MigrateDocTemplatesToCollections` 接 templates → documents 流转 | 在 diagram_sets 表里 seed（每个文件一个 builtin diagram set）|
| **markdown 样例** | 同函数链路一起 walk markdown/ + 配对 markdown_examples/ + 入 documents | 同上 | N/A（diagram_sets 不存 markdown）|
| **优点** | 直接到目标态 documents 表；与现有 ensureDefaultCollectionForMigration 复用；与「文档为中心」语义对齐 | 完整复用旧 seedFromFS 函数 | 简单 |
| **缺点** | 新增 1 个 ~200 行函数 | templates 表当中间态，意义不明 | diagram_sets 数百行会污染 /draw 模板库 modal（用户感知）|
| **决策** | ✅ 采用 | ❌ | ❌ |

## 二、最终方案

### A. compose 加 MinIO 服务

`deployments/docker-compose.drawv3-smoke.yml`：

1. **删除** server 服务里 4 个空值 env（让走 default），改成显式正确值：
   ```yaml
   - MINIO_ENDPOINT=minio:9000
   - MINIO_ACCESS_KEY=admin
   - MINIO_SECRET_KEY=Admin123456!
   - MINIO_BUCKET=codescalpel
   - MINIO_PUBLIC_ENDPOINT=http://localhost:9100
   - MINIO_USE_SSL=false
   ```
   `PUBLIC_ENDPOINT` 关键：presigned URL 给浏览器/外部客户端用，需要从 host 可达（不是 docker 网络内 `minio:9000`）。

2. **新增** minio 服务：
   ```yaml
   minio:
     image: minio/minio:RELEASE.2024-11-07T00-52-20Z
     container_name: drawv3-minio
     command: server /data --console-address ":9001"
     environment:
       MINIO_ROOT_USER: admin
       MINIO_ROOT_PASSWORD: Admin123456!
     ports:
       - "9100:9000"   # S3 API
       - "9101:9001"   # web console
     volumes:
       - ./.data-drawv3/minio:/data
     healthcheck:
       test: ["CMD", "curl", "-f", "http://localhost:9000/minio/health/live"]
       interval: 10s
       timeout: 3s
       retries: 5
   ```

3. server 服务 `depends_on` 加 `minio: { condition: service_healthy }`。

`s3Client.EnsureBucket()` 启动时自动建 codescalpel bucket，不需要 minio-init 容器。

### B. 实装 `MigrateDiagramTemplatesToCollections`

新文件 `internal/bootstrap/migrate_diagram_templates.go`：

```go
package bootstrap

import (
    "embed"
    "fmt"
    "log/slog"
    "strings"
    "github.com/google/uuid"
    "gorm.io/gorm"
    "github.com/quboliu/code-scalpel/backend/internal/models"
)

// 4 个引擎 embed → 复用 seed_templates.go 的 mermaidFS / graphvizFS / d2FS / plantumlFS
// 但 Go embed 不能跨文件共享，需要在本文件重新 //go:embed 或导出 getter

// 设计：本文件直接 //go:embed 4 个目录（与 seed_templates.go 双份；Go 编译时 dedup 不会真重复）
// 注：embed FS 是变量级，重复 embed 在 binary 里实际复用同一份数据，无空间浪费

//go:embed templates/mermaid/*.mmd
var diagMermaidFS embed.FS
//go:embed templates/graphviz/*.dot
var diagGraphvizFS embed.FS
//go:embed templates/d2/*.d2
var diagD2FS embed.FS
//go:embed templates/plantuml/*.puml
var diagPlantumlFS embed.FS

type diagFenceSpec struct {
    Lang    string       // markdown fence 标识（mermaid/dot/d2/plantuml）
    FS      embed.FS
    Dir     string
    Ext     string
    Engine  string
}

var diagSpecs = []diagFenceSpec{
    {Lang: "mermaid",  FS: diagMermaidFS,  Dir: "templates/mermaid",  Ext: ".mmd",  Engine: "mermaid"},
    {Lang: "dot",      FS: diagGraphvizFS, Dir: "templates/graphviz", Ext: ".dot",  Engine: "graphviz"},
    {Lang: "d2",       FS: diagD2FS,       Dir: "templates/d2",       Ext: ".d2",   Engine: "d2"},
    {Lang: "plantuml", FS: diagPlantumlFS, Dir: "templates/plantuml", Ext: ".puml", Engine: "plantuml"},
}

// MigrateDiagramTemplatesToCollections walks every diagram template under
// internal/bootstrap/templates/{mermaid,d2,graphviz,plantuml} and inserts a
// markdown document per file into the admin user's default collection,
// wrapping the source in a fenced code block of the right language.
// Idempotent by (collection_id, title).
func MigrateDiagramTemplatesToCollections(db *gorm.DB, adminUserID uuid.UUID) error {
    collection, err := ensureDefaultCollectionForMigration(db, adminUserID)
    if err != nil {
        return err
    }
    totalCreated := 0
    for _, spec := range diagSpecs {
        entries, err := spec.FS.ReadDir(spec.Dir)
        if err != nil {
            slog.Warn("读取 embed diagram dir 失败", "dir", spec.Dir, "error", err)
            continue
        }
        for _, e := range entries {
            if e.IsDir() || !strings.HasSuffix(e.Name(), spec.Ext) { continue }
            body, err := spec.FS.ReadFile(spec.Dir + "/" + e.Name())
            if err != nil { continue }
            title := strings.TrimSuffix(e.Name(), spec.Ext) + " (" + spec.Engine + ")"
            // 去重
            var existing models.Document
            if err := db.Where("collection_id = ? AND title = ?", collection.ID, title).First(&existing).Error; err == nil {
                continue
            }
            md := fmt.Sprintf("# %s\n\n```%s\n%s\n```\n", title, spec.Lang, string(body))
            tagsJSON := fmt.Sprintf(`["%s","sample","builtin"]`, spec.Engine)
            doc := models.Document{
                CollectionID: collection.ID,
                Title:        title,
                Icon:         engineIcon(spec.Engine),
                Tags:         tagsJSON,
                Content:      buildMinimalPlateContent(md),
                Markdown:     md,
                WordCount:    len(strings.Fields(md)),
                CreatedBy:    adminUserID,
            }
            if err := db.Create(&doc).Error; err != nil {
                slog.Warn("插入 diagram doc 失败", "title", title, "error", err)
                continue
            }
            totalCreated++
        }
    }
    if totalCreated > 0 {
        slog.Info("Seeded diagram template documents", "count", totalCreated)
    }
    return nil
}

func engineIcon(engine string) string {
    switch engine {
    case "mermaid":  return "🧜"
    case "graphviz": return "🌳"
    case "d2":       return "📐"
    case "plantuml": return "🌿"
    default:         return "📄"
    }
}
```

### C. 修复 markdown templates seed 链

新文件 `internal/bootstrap/migrate_markdown_templates.go`（或合并到上面文件）：

```go
// MigrateMarkdownTemplatesToCollections walks templates/markdown/*.md and
// pairs each with templates/markdown_examples/*.md (if exists), then inserts
// 2 documents per pair (framework + example) into the admin user's default collection.
// Idempotent by (collection_id, title).
func MigrateMarkdownTemplatesToCollections(db *gorm.DB, adminUserID uuid.UUID) error {
    collection, err := ensureDefaultCollectionForMigration(db, adminUserID)
    if err != nil { return err }
    entries, err := markdownFS.ReadDir("templates/markdown")
    if err != nil { return err }
    totalCreated := 0
    for _, e := range entries {
        if e.IsDir() || !strings.HasSuffix(e.Name(), ".md") { continue }
        baseName := strings.TrimSuffix(e.Name(), ".md")
        meta, ok := DocTemplateRegistry[baseName]
        if !ok { continue }
        framework, _ := markdownFS.ReadFile("templates/markdown/" + e.Name())
        example, _ := markdownExamplesFS.ReadFile("templates/markdown_examples/" + e.Name())

        // 写 framework
        if err := upsertDoc(db, collection.ID, adminUserID,
            meta.Name+" (框架)", "📋", meta.Tags, string(framework)); err == nil {
            totalCreated++
        }
        // 写 example（如果存在）
        if len(example) > 0 {
            if err := upsertDoc(db, collection.ID, adminUserID,
                meta.Name+" (示例)", "📖", meta.Tags, string(example)); err == nil {
                totalCreated++
            }
        }
    }
    if totalCreated > 0 {
        slog.Info("Seeded markdown template documents", "count", totalCreated)
    }
    return nil
}
```

### D. cmd/server/main.go 加调用

在现有 `MigrateDocTemplatesToCollections` 之后插入：

```go
if cfg.DemoUser.Email != "" && demoUser.ID != uuid.Nil {
    if err := bootstrap.MigrateDiagramTemplatesToCollections(db, demoUser.ID); err != nil {
        slog.Warn("Failed to migrate diagram templates to collections", "error", err)
    }
    if err := bootstrap.MigrateMarkdownTemplatesToCollections(db, demoUser.ID); err != nil {
        slog.Warn("Failed to migrate markdown templates to collections", "error", err)
    }
}
```

### E. seed-gin 脚本

`scripts/seed-gin-codeset.sh`：

```bash
#!/usr/bin/env bash
set -euo pipefail

SERVER=${SERVER:-http://localhost:8280}
TMP=$(mktemp -d)
trap "rm -rf $TMP" EXIT

# 1. 登录拿 token
TOKEN=$(curl -s -X POST $SERVER/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@codescalpel.local","password":"Admin123456!"}' \
  | python3 -c 'import json,sys;print(json.load(sys.stdin)["token"])')

# 2. clone + zip
git clone --depth=1 https://github.com/gin-gonic/gin "$TMP/gin"
(cd "$TMP" && rm -rf gin/.git && zip -rq gin.zip gin)

# 3. POST /projects 创建
PROJECT_ID=$(curl -s -X POST $SERVER/api/v1/projects \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"gin (sample)","visibility":"private","source_type":"zip_upload","language":"go","description":"github.com/gin-gonic/gin shallow clone — default sample"}' \
  | python3 -c 'import json,sys;print(json.load(sys.stdin)["id"])')
echo "project: $PROJECT_ID"

# 4. 拿 presigned URL
UPLOAD_URL=$(curl -s -X POST $SERVER/api/v1/projects/$PROJECT_ID/upload-url \
  -H "Authorization: Bearer $TOKEN" \
  | python3 -c 'import json,sys;print(json.load(sys.stdin)["upload_url"])')

# 5. PUT 上传
curl -s -X PUT --upload-file "$TMP/gin.zip" "$UPLOAD_URL"

# 6. POST upload-complete
curl -s -X POST $SERVER/api/v1/projects/$PROJECT_ID/upload-complete \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{}' > /dev/null

# 7. POST analyze（best-effort，allow 失败）
curl -s -X POST $SERVER/api/v1/projects/$PROJECT_ID/analyze \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{}' > /dev/null || true

echo "OK"
```

实际 endpoint 路径要看 router.go 确认，可能稍调整。

### F. 验证流程

1. `docker compose -p drawv3-smoke down -v`（**清数据卷**，干净起步）
2. `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend`
3. `docker compose -p drawv3-smoke up -d`
4. 等 5 容器 healthy
5. 查 DB: `documents COUNT ≥ 150`、`projects = 0`、`diagram_sets = 6`
6. 跑 `scripts/seed-gin-codeset.sh` 验证 gin 上传链路
7. 查 DB: `projects = 1`、再次确认 documents 不退
8. 跑 `node scripts/draw-v3-ui-smoke.mjs` (31/31)
9. 跑 `node scripts/draw-v3-saveas-smoke.mjs` (8/8)
10. 浏览器手工：`/documents`、`/codesets`、`/draw` 各扫一眼

## 三、回滚方案

| 退路 | 命令 |
| --- | --- |
| 单 commit 全回滚 | `git revert <sha>` |
| 仅 compose 回滚 | `git checkout HEAD~1 -- deployments/docker-compose.drawv3-smoke.yml` |
| 仅 bootstrap 回滚 | `git checkout HEAD~1 -- internal/bootstrap/` |
| 数据回滚 | `docker compose -p drawv3-smoke down -v && up -d` 重新 bootstrap |

## 四、高风险评估（P 级附加）

| 风险 | 评级 | 缓解 |
| --- | --- | --- |
| 后端 bootstrap 抛 fatal 起不来 | 中 | 所有新 seed 用 slog.Warn 非 fatal；提前在 dev 单元测一次（如果有 db mock）|
| MinIO 镜像拉不动 | 低 | 用 release tag 不是 latest |
| presigned URL endpoint mismatch（minio:9000 vs localhost:9100）| 中 | 显式设 `MINIO_PUBLIC_ENDPOINT=http://localhost:9100`；脚本里 curl PUT 用返回的 URL 原样打 |
| 大量 documents seed 慢 | 低 | 单次 ~1s，可接受 |
| analyze job 卡住 | 低 | best-effort，不阻塞 verify |
| 用户已有 saveas 测试数据被 `down -v` 清掉 | 低 | 已与用户沟通本任务会 reset DB |

## 五、灰度/分批发布建议

drawv3-smoke 不是 prod，不需要灰度。

未来 prod 部署：
- 部署前 stage 环境跑一次，确认 documents seed 计数符合预期
- prod 第一次部署可考虑跳过 `down -v`（即不强制清数据），让 idempotent 检查接管 — 但首次 seed 会很慢（150+ 行）

## 六、监控观察点

- `documents` 表行数（部署后立即查，应 ≥ 150）
- bootstrap 日志中 `Seeded diagram template documents`、`Seeded markdown template documents` 行
- MinIO console (`http://localhost:9101`) bucket `codescalpel` 是否自动创建
- gin seed 脚本 exit code = 0

## 七、commit 拆分计划

**1 个 commit**（P 级范围但内部逻辑紧耦合，不便拆分；闭环靠 task 文档而非 commit 历史）：

```
feat(deploy): drawv3-smoke seed overhaul — MinIO + bootstrap fix + gin sample

- compose 加 minio 服务（image RELEASE.2024-11-07）+ healthcheck + ports 9100/9101
- server env 修正 MINIO_* 从空覆盖改为有效值
- bootstrap 新增 MigrateDiagramTemplatesToCollections + MigrateMarkdownTemplatesToCollections，
  把 templates/{mermaid,d2,graphviz,plantuml,markdown,markdown_examples} 全量 fenced markdown
  入 documents 表（admin 默认 collection，去重 by title）
- cmd/server/main.go 加调用链
- scripts/seed-gin-codeset.sh 新增 — git shallow clone gin + zip + 5 步 upload API
- documents 预期 seed ~157 行；projects 预期 1 行（gin）
- 31+8 项 puppeteer smoke 全绿回归
- memory feedback_deploy_default_sample 升级标注「已自动化」

task: 202605181059-deploy-seed-overhaul
```
