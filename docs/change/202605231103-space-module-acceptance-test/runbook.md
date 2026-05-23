# Space 模块标准回归测试 runbook

回归 Space 模块时按本 runbook 走一遍，确认所有功能在合并新代码前未被破坏。预计耗时 **5-10 分钟**。

---

## 前置条件

| 项 | 期望状态 |
|---|---|
| `codescalpel-server` 容器 | 已起、`/api/v1/auth/login` 返 200 |
| `codescalpel-postgres` | healthy |
| 管理员账号 | `admin@codescalpel.local` / `Admin123456!` |
| 仓库 cwd | `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel`（main checkout） |

如果端口或凭证不是默认值，用环境变量覆盖：

```bash
API_BASE=http://prod:8080/api/v1 \
EMAIL=ops@codescalpel.local \
PASSWORD='....' \
bash scripts/space-acceptance-test.sh
```

---

## 阶段一：后端 API 自动化（必跑）

```bash
bash scripts/space-acceptance-test.sh
```

**期望输出**：

```
[PASS] test_create_markdown
[PASS] test_create_csv
[PASS] test_create_drawio_empty
[PASS] test_create_d2
[PASS] test_create_graphviz
[PASS] test_create_excalidraw
[PASS] test_unknown_file_kind
[PASS] test_upload_svg
[PASS] test_upload_png
[PASS] test_upload_jpg
[PASS] test_rename
[PASS] test_subtree_delete
[PASS] test_optimistic_lock
[PASS] test_revisions
pass: 14
fail: 0
```

退出码 0 = 全过；非 0 = 有 fail，看 `[FAIL] xxx: <reason>` 行定位。

**覆盖维度**：

| 维度 | 测试函数 |
|---|---|
| 9 种 file kind 识别 | 7 个 create + 3 个 upload |
| GET /tree 子树完整性 | rename 验证（rename bug 已知曾导致 P0） |
| 子树级联软删除 | subtree_delete |
| 乐观锁冲突 | optimistic_lock |
| 历史版本链 | revisions |
| 未知扩展名兜底 | unknown_file_kind |

脚本特性：

- **幂等**：每次跑前清理上一轮的测试 codeset 残留
- **隔离**：所有数据落到名为 `space-acceptance` 的测试 codeset，不污染生产 codeset
- **零依赖**：只用 bash + curl + python3（不需要 jq）

---

## 阶段二：单元/集成测试（建议跑）

```bash
# Go 后端测试
go test ./pkg/api/space/...

# 前端 Markdown 测试
cd web/app && npm test -- --run src/__tests__/space/markdown-roundtrip.test.ts
cd web/app && npm test -- --run src/__tests__/space/markdown-live-render.test.tsx
```

**期望**：

- `pkg/api/space`：ok
- `markdown-roundtrip`：9 passed
- `markdown-live-render`：1 passed（覆盖 13 个真语义标签 querySelector）

---

## 阶段三：UI 视觉验证（人工，每个 file kind 一遍）

打开 `http://localhost:3000/codesets/<id>/space?path=<file>`（用 acceptance 测试创建出来的 `space-acceptance` codeset，或手工新建一个，路径列表见阶段一的产物）。

### 3.1 Markdown 三模式

| 模式 | 验证点 |
|---|---|
| `split` | 左 Monaco 编辑、右 MarkdownView 渲染同步 |
| `live` | Plate 编辑器，标题/粗体/表格/代码块呈现 Things 主题；F12 Console 无 `Cannot find a DOM node for Slate node` |
| `read` | 只读，Things 主题渲染完整 |

### 3.2 CSV 双模式

| 模式 | 验证点 |
|---|---|
| `text` | Monaco 编辑 raw CSV |
| `grid` | 表格视图，>500 行有 banner 提示截断 |

### 3.3 DiagramEditor

| Kind | 验证点 |
|---|---|
| `d2` | 编辑 + 实时渲染 d2 图（连 d2-renderer:3003） |
| `drawio` | 空文件能进入编辑器（A4 修复）、保存 |
| `excalidraw` | 编辑 + 保存 |
| `graphviz` (.dot/.gv) | 编辑 + 渲染 DOT |

### 3.4 ImageViewer

| Kind | 验证点 |
|---|---|
| `svg` | 渲染矢量图 |
| `image` (png/jpg) | 渲染位图，SSR hydration 无报错 |

### 3.5 文件树交互

- 拖拽文件到目录 → 路径正确变更（DnD）
- 右键文件 ⋯ → 重命名 / 删除
- 删除目录 → 子文件全部消失（不留 orphan）

---

## 阶段四：常见排错

| 现象 | 可能原因 | 应对 |
|---|---|---|
| `[FAIL] login: login response missing token` | server 未起或凭证错 | `docker ps`、查 `auth/login` curl 直返 |
| `[FAIL] test_rename: target path missing` | `buildTree` 树结构 bug（曾有过） | 查 service.go:961 是否把 `*node` 改成 `node`；检查 `dto.go:23` 是否是 `[]*SpaceNode` |
| `[FAIL] test_create_drawio_empty: defaultSource is empty or undefined` | 测试旧版断言，已知不需要后端返回 defaultSource | 升级到 task `202605231103` 之后的脚本版本 |
| Live 模式所有元素塌成纯文本 | Plate components map 未配置 | 检查 `_components/editors/MarkdownEditor.tsx` 是否传 `components: MARKDOWN_COMPONENTS` |
| 502 / 容器 unhealthy | server 或 postgres 没起 | `docker compose -f deployments/docker-compose.yml up -d --build server` |

---

## 阶段五：合并到 main 前的硬门禁

PR 合 main 前**必须全部满足**：

1. `bash scripts/space-acceptance-test.sh` 退出 0 / 14 PASS
2. `go test ./pkg/api/space/...` 通过
3. 前端 markdown 两个测试全通过
4. UI 视觉验证至少跑过一遍 markdown (live) + 一个 image + 一个 diagram

任一不满足 → 不可 merge。

---

## 附录：测试素材 fixture

| 路径 | 用途 | 大小 |
|---|---|---|
| `scripts/testdata/space-1x1.png` | 上传 png 用 | 69 字节 |
| `scripts/testdata/space-1x1.jpg` | 上传 jpg 用 | 281 字节 |
| `web/app/public/favicon.svg` | 上传 svg 用（已存在仓库） | ~ |

graphviz / excalidraw / drawio / d2 / markdown / csv 的内容草案见同目录下 `_agy-samples-design.md`（agy 设计），可作为手工 UI 验证的样例素材。
