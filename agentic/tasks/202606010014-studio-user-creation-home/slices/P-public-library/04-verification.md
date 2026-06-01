# 04 部署与验证：公共库前端（P-public）

- Task ID: 202606010014-studio-user-creation-home / 切片 P-public
- 日期: 2026-06-01
- 设计依据: `03b-design-public-library-and-labels.md` 第一节

## 一、变更范围

后端（A 级，additive）：
- `ListFilter.Scope` + `GET /diagrams?scope=public`：`scope=public` 用 `publicScopeWhere`（builtin OR published），排除调用者私有草稿。其它调用方（draw library modal 等）默认不变。

前端：
- `/diagram-sets`：传 `scope=public`，文案改「公共图库」，去「新建空白图」改为「去 Studio 创作」，detail drawer 加 `readOnly`（隐藏改名/描述/标签编辑、重索引、删除），卡片不再传 onReindex。
- `/doc-collections`：重写为「公共文章库」，拉 `GET /public/documents`（新 `api.documents.listPublic`），去掉新建/置顶/归档/删除/标签管理，只读画廊 + 前端标签 OR 聚合。
- `/doc-collections/[documentId]`：非 owner（`doc.created_by !== useAuthStore.user.id`）渲染纯只读分支（隐藏编辑切换/标题输入/标签编辑/AI 建议/Agent 模块），owner 仍走完整编辑器。

## 二、构建/单测

- `go build ./...` → 通过。
- 新增聚焦集成测试 `TestListPublicScopeExcludesOwnDrafts`（sqlite 内存）：默认 scope 含自己草稿；public scope 排除自己草稿、含 published + builtin。`go test ./pkg/api/diagramset/` 通过。
- `npx tsc --noEmit` → 0 error。

## 三、真实端点症状级验证（隔离栈 server :8580）

镜像 `code-scalpel-server:studio-public` 从 worktree 重建；`docker-compose.studio-verify.yml -p studio-verify` 起 postgres+minio+server；用户 A=demo admin，用户 B=注册 throwaway。验完即拆，未碰 live。

curl 断言（全过）：
- B `GET /diagrams?scope=public`：见 A 的草稿=false、见 A 的已发布=true、builtin=141。
- A `GET /diagrams`（默认）见自己草稿=true；A `GET /diagrams?scope=public` 见自己草稿=false（owner 也被公共 scope 排除）。
- B `GET /public/documents`：total=1，见 A 已发布文档=true、见 A 草稿=false。
- B `GET /documents/<A已发布>`：返回标题（serve 已发布快照）；B `GET /documents/<A草稿>`：404。

puppeteer（用户 B token 注入，dev :3400 → server :8580，14/14 过）：
- `/diagram-sets`：公共图库表头、隐藏 A 草稿、显示 A 已发布、「去 Studio 创作」、drawer 无重索引。
- `/doc-collections`：公共文章库表头、显示已发布、隐藏草稿、无「新建文档」。
- `/doc-collections/<已发布>`：标题/正文可见、「只读」徽标、无「编辑」切换。

## 四、已知环境限制（非回归）

puppeteer console 两条 502 = `POST /api/v1/render/d2`：drawer 内置 d2 图的 inline GraphRenderer 调 d2 渲染代理；隔离栈最小化只起 postgres+minio+server，无 d2 渲染 sidecar，故 502。**与本切片改动无关**（既有 GraphRenderer 行为），页面本体渲染正常。

## 五、结论

公共库前端切片闭环：后端 scope 隔离 + doc 公共读 + 非 owner 只读 viewer，真实端点 + 浏览器双层症状级验证通过。
