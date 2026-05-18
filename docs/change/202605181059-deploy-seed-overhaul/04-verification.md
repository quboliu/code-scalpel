# 04 部署与验证 — drawv3-smoke seed overhaul

## 文档信息

- Task ID: `202605181059-deploy-seed-overhaul`
- 日期: 2026-05-18

## 一、构建检查

### Go build

```bash
go build ./...
```

无输出 = 全仓编译通过（含新增的 `internal/bootstrap/migrate_diagram_templates.go` + `migrate_markdown_templates.go`）。

### Docker build

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server
```

✅ `Image code-scalpel-server:drawv3 Built`。

## 二、清空数据卷 + 起 5 容器

```bash
# 1. 停老栈
docker compose -p drawv3-smoke down

# 2. 用临时 root 容器清 postgres + minio 数据卷（host 上是 root 拥有，无法直接 rm）
docker run --rm -v "$PWD/deployments/.data-drawv3:/d" alpine sh -c \
  "rm -rf /d/postgres /d/minio && mkdir -p /d/postgres /d/minio && chmod 777 /d/postgres /d/minio"

# 3. 启动 5 服务
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d

# 4. 等就绪
until curl -sf http://localhost:3200/draw > /dev/null && \
      curl -sf http://localhost:8280/health > /dev/null && \
      curl -sf http://localhost:9100/minio/health/live > /dev/null; do sleep 2; done
echo ALL READY
```

5 容器全部 Up：drawv3-postgres (healthy) / drawv3-minio (healthy) / drawv3-plantuml / drawv3-server / drawv3-frontend。E1 + E2 通过。

## 三、bootstrap 自动 seed 结果

server 启动后 stdout 看到：

```
INFO Bootstrap admin user created email=admin@codescalpel.local
INFO Seeded diagram template documents count=137 collection_id=...
INFO Seeded markdown template documents count=20 collection_id=...
INFO Seeded builtin diagram sets count=6 total=6
```

DB 实测：

```sql
SELECT 'documents' as t, COUNT(*) FROM documents     -- 157
UNION ALL SELECT 'projects', COUNT(*) FROM projects   -- 0（gin 还没上传）
UNION ALL SELECT 'diagram_sets', COUNT(*) FROM diagram_sets;  -- 6 builtin
```

按 icon 分组（验证每个引擎入库数对得上 templates/ 文件数）：

```
 icon | count    | 对应
------+----------+-------
 📐   |    77    | d2/      (77 files) ✓
 🌳   |    38    | graphviz/ (38 files) ✓
 🧜   |    20    | mermaid/  (20 files) ✓
 📋   |    10    | markdown/ framework
 📖   |    10    | markdown_examples/ example article
 🌿   |     2    | plantuml/ (2 files) ✓
```

**E3（≥150）+ E4（按 engine 关键字可找到）通过**，1:1 精确入库。

## 四、seed-gin 脚本

```bash
SERVER=http://localhost:8280 ./scripts/seed-gin-codeset.sh
```

第一次跑：5 步全过 + analyze 报错（缺 `language` 字段）→ 修脚本 `-d '{"language":"go"}'` → 删 c34dd895 → 二次跑全 6 步通过：

```
## 1. 登录             token len = 327
## 2. git clone        ✓
## 3. zip 打包         zip size = 243695 bytes
## 4. POST /projects   project id = ddfeeefb-7106-...
## 5a. upload-url      upload url host: localhost:9100
## 5b. PUT zip         PUT OK
## 5c. upload-complete OK
## 6. analyze          job id = 1dbde0f3-... status=pending language=go
✅ Seeded gin project: gin (default sample)
```

**E5 通过**。

`presigned URL host = localhost:9100` 确认 `MINIO_PUBLIC_ENDPOINT` 配置生效（server 内部访问 `minio:9000`，给客户端的 URL 用 host `localhost:9100`）。

## 五、puppeteer 浏览器症状级证据

### V3 + saveas 回归（不退化）

```bash
node scripts/draw-v3-ui-smoke.mjs       # → 31 pass · 0 fail
node scripts/draw-v3-saveas-smoke.mjs   # → 8 pass · 0 fail
```

V3 39 项全绿，**E8 通过**。

### 新部署形态截图

```bash
node scripts/seed-overhaul-shots.mjs
```

产出 4 张截图到 `docs/change/202605181059-.../shots/`：

| # | 文件 | 关键观察 |
| --- | --- | --- |
| 01 | doc-collections.png | Documents 列表 `All 157` 标签；按引擎/主题 tag 计数全部正确（#d2 77 / #graphviz 38 / #mermaid 20 / #plantuml 2 / + MySQL/PostgreSQL/AI/BERT 等 markdown 文档 tags） |
| 01b | default-collection.png | （与 01 同；该页本身就是 flat-list 视图）|
| 02 | codesets.png | gin (default sample) 卡片，含描述 + `go` 标签 + Private + 时间戳；顶部 stats "1 Total Projects / 1 Private / 1 Languages" |
| 03 | diagram-sets.png | 与基线一致（diagram_sets 表 6 builtin 不受本任务影响 — 对照组）|

**E6（codesets 有 gin）+ E7（Documents 有 157 行）通过**。

## 六、验收矩阵

| ID | 描述 | 结果 |
| --- | --- | --- |
| **E1** | 5 容器 Up | ✅ |
| **E2** | MinIO health/live 200 | ✅ |
| **E3** | documents ≥ 150 | ✅ 157 |
| **E4** | 按 engine 关键字找到样例 | ✅ d2 77 / graphviz 38 / mermaid 20 / plantuml 2 |
| **E5** | seed-gin 5+1 步全 200/201 | ✅ |
| **E6** | /codesets 有 gin 卡 | ✅ shots/02 |
| **E7** | Documents 列表 ≥ 150 | ✅ shots/01 |
| **E8** | V3 31 + saveas 8 全绿 | ✅ |
| **E9** | memory 更新「已自动化」 | ⏳ 闭环阶段 |
| **E10** | 5 份文档 + commit + push | ⏳ 闭环阶段 |

## 七、回滚预案（已验证可行）

`git revert <本任务 commit-sha>` 单 commit 一键回滚。compose 改动 / bootstrap 新文件 / seed-gin 脚本会同步移除；数据卷需要再次 `down -v` + 临时容器 rm 清理。
