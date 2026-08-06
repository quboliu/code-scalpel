# 04 验证记录

## 文档信息

- Task ID: 202606040153-composer-mention-bugfix
- 需求标题: 修复 Composer 建议弹层与 `@` 资源可见性问题
- 日期: 2026-06-04
- 负责人: Codex

## 1. 复现与诊断证据

### 1.1 修复前真实页面证据

使用 `agentic/tasks/202606040153-composer-mention-bugfix/composer-live-repro.cjs` 在真实 `http://192.168.67.3:3000/` Cody 页面输入 `/` 与 `@`。

关键 DOM/CSS 证据：

- `/` 弹层存在，computed `backgroundColor = rgba(0, 0, 0, 0)`，`zIndex = auto`，截图 `/tmp/composer-slash-before.png`。
- `@` 弹层存在，computed `backgroundColor = rgba(0, 0, 0, 0)`，`zIndex = auto`，截图 `/tmp/composer-at-before.png`。
- 浏览器 console error 为 0；问题是样式/可见性，不是前端运行时崩溃。

资源 API 证据：

- `GET /diagrams?scope=mine&page_size=200`: total 4。
- `GET /diagrams?page_size=200`: total 145。
- `GET /diagrams?scope=public&source_kind=builtin&page_size=8`: total 141。
- `GET /documents?scope=mine&page_size=200`: total 12。
- `GET /space/my-files?kinds=markdown&page_size=50`: total 15。

结论：

- 弹层透明的直接证据是 computed CSS，不是截图猜测；根因是 Tailwind 未生成 `bg-popover`。
- `/diagram-sets` 大量资源不可 `@` 的直接证据是 Cody 修复前只拉 `scope=mine`，未拉平台 builtin 图集。
- `/doc-collections` 可见汇聚资源不可 `@` 的直接证据是 Cody 修复前没有 Space markdown `file` kind。

### 1.2 假设验证

| 假设 | 证据 | 结论 |
| --- | --- | --- |
| Tailwind 未生成 popover 背景导致透明 | `globals.css` 有 `--popover`，`tailwind.config.js` 缺 `popover` 色板；修复前 computed bg 透明 | 成立 |
| 候选拍平截断会饥饿后置 kind | 修复前 writing paradigm API total 2，裸 `@` DOM 只出现 1 条 | 成立 |
| `/diagram-sets` 可见 builtin 图集未进入 Cody `@` | `scope=mine` total 4，builtin total 141 | 成立 |
| `/doc-collections` 汇聚的 Space markdown 未进入 Cody `@` | `/space/my-files?kinds=markdown` total 15，Cody 修复前无 `file` kind | 成立 |
| 前端可选资源若后端不水合会丢上下文 | `pkg/agent/references.go` 修复前 owner-only 图集、writing 用 template id、无 file kind | 成立 |

## 2. 自动化验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 前端候选合并单测 | `npm test -- --run src/__tests__/components/composer-candidates.test.ts` | 通过；1 个测试文件、1 个测试通过 |
| 后端 resolver 回归测试 | `/usr/local/go/bin/go test ./pkg/agent -run 'TestResolveReferenceContext|TestLoadCommandSkillPrompt|TestComposeAskQuery'` | 通过 |
| diff 空白检查 | `git diff --check` | 通过 |
| debug instrumentation 清理 | `rg -n "\\[DEBUG-" pkg web/app/src agentic/tasks/202606040153-composer-mention-bugfix` | 无匹配 |
| 本地前端生产构建 | `npm run build` | 通过；Next build 完整成功 |
| Docker 镜像构建 | `docker compose -f deployments/docker-compose.yml build server frontend` | 通过；server/frontend 镜像 built |

## 3. 部署验证

部署命令：

```bash
docker compose -f deployments/docker-compose.yml up -d --no-deps server frontend
```

服务状态：

- `docker compose -f deployments/docker-compose.yml ps server frontend`: `codescalpel-server` 为 healthy，`codescalpel-frontend` 为 Up。
- `curl http://192.168.67.3:3000/`: HTTP 200。
- `curl http://192.168.67.3:8080/health`: HTTP 200。

## 4. 症状级回归验证

执行：

```bash
CS_EMAIL="$(awk -F= '/NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL/ {print $2; exit}' deployments/docker-compose.yml)" \
CS_PASSWORD="$(awk -F= '/NEXT_PUBLIC_DEFAULT_LOGIN_PASSWORD/ {print $2; exit}' deployments/docker-compose.yml)" \
CS_SHOT_SUFFIX=after \
node agentic/tasks/202606040153-composer-mention-bugfix/composer-live-repro.cjs
```

验证结果：

- `CONSOLE_ERRORS: 0`。
- `/` 弹层：`backgroundColor = rgb(255, 255, 255)`，`zIndex = 50`，截图 `/tmp/composer-slash-after.png`。
- 裸 `@` 弹层：`backgroundColor = rgb(255, 255, 255)`，`zIndex = 50`，截图 `/tmp/composer-at-after.png`。
- 裸 `@` DOM 中出现 `File`、`Document`、`Writing paradigm`、自有 `Diagram set`、builtin `Diagram set`，并保留 `Browse all...`。
- `@发布验证` DOM 中出现 `发布验证.md`，kind 为 `File`，截图 `/tmp/composer-at-file-after.png`；相关 `/space/my-files?kinds=markdown&q=发布验证` 请求返回 200。
- `@基础流程（D2）` DOM 中出现 `基础流程（D2）`，kind 为 `Diagram set`，截图 `/tmp/composer-at-builtin-diagram-after.png`；相关 `/diagrams?scope=public&source_kind=builtin&q=基础流程（D2）` 请求返回 200。

截图人工检查：

- `/tmp/composer-slash-after.png`: `/` 候选弹层为实体白底，背景内容没有透入候选行。
- `/tmp/composer-at-after.png`: 裸 `@` 候选弹层为实体白底，首屏候选跨 kind 展示。
- `/tmp/composer-at-file-after.png`: Space markdown file 搜索可见。
- `/tmp/composer-at-builtin-diagram-after.png`: 平台 builtin 图集搜索可见。

说明：诊断脚本仍记录 `overlappingBehindTextCount`，该指标只表示几何区域后方有文字；修复后的判定依据是 computed `backgroundColor`/`zIndex` 与截图，证明后方文字已被实体背景遮住，不再视觉透出。

## 5. 验证结论

- AC-1 `/` 弹层可读：通过。
- AC-2 `@` 弹层可读：通过。
- AC-3 Cody `@` 可见图集：通过，自有图集和平台 builtin 图集均可见。
- AC-4 Cody `@` 可见文件/文档：通过，Space markdown file 可见，原有 document 仍可见。
- AC-5 真实前端验证：通过，已用真实 endpoint、真实页面、DOM/CSS、截图和 console 结果验证。
