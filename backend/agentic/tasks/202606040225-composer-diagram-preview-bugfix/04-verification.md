# 04 验证记录

## 文档信息

- Task ID: 202606040225-composer-diagram-preview-bugfix
- 需求标题: 修复 Composer `@` 浏览图集时预览破图
- 日期: 2026-06-04
- 负责人: Codex

## 1. 修复前复现证据

真实页面复现脚本：

```bash
CS_EMAIL="$(awk -F= '/NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL/ {print $2; exit}' deployments/docker-compose.yml)" \
CS_PASSWORD="$(awk -F= '/NEXT_PUBLIC_DEFAULT_LOGIN_PASSWORD/ {print $2; exit}' deployments/docker-compose.yml)" \
CS_SHOT_SUFFIX=before \
node agentic/tasks/202606040225-composer-diagram-preview-bugfix/diagram-preview-repro.cjs
```

修复前结果：

- overlay 已打开。
- `images[0].alt = 未命名图`。
- `images[0].src = /diagrams/6d442a23-0767-4fe6-a19a-5385914700c8/thumbnail?v=1780457057`。
- `images[0].currentSrc = http://192.168.67.3:3000/diagrams/6d442a23-0767-4fe6-a19a-5385914700c8/thumbnail?v=1780457057`。
- `images[0].complete = true`。
- `images[0].naturalWidth = 0`。
- 图片请求 `http://192.168.67.3:3000/diagrams/.../thumbnail?...` 返回 404。
- console error 数量为 2，均为图片 404。
- 源码 `<pre>` 正常显示 `flowchart TD ...`。

补充 curl：

- `http://192.168.67.3:3000/diagrams/.../thumbnail?...`: HTTP 404。
- `http://192.168.67.3:8080/api/v1/diagrams/.../thumbnail?...`: HTTP 404。

结论：根因不是单纯前端把相对 URL 打到 3000；后端 thumbnail proxy 同样返回 404。BrowseModal 无条件优先渲染 `<img>`，因此把过期/缺失 thumbnail 暴露成破图。

## 2. 自动化验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| BrowseModal 回归测试 | `npm test -- --run src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 通过；2 个测试文件、2 个测试通过 |
| 前端生产构建 | `npm run build` | 通过 |
| diff 空白检查 | `git diff --check` | 通过 |
| debug instrumentation 清理 | `rg -n "\\[DEBUG-" web/app/src agentic/tasks/202606040225-composer-diagram-preview-bugfix` | 无匹配 |
| Docker frontend build | `docker compose -f deployments/docker-compose.yml build frontend` | 通过 |

说明：第一次 BrowseModal 测试失败是测试断言命中两个相同源码文本节点，不是产品代码失败；已修正为检查 GraphRenderer 容器内容，随后通过。

## 3. 部署验证

部署命令：

```bash
docker compose -f deployments/docker-compose.yml up -d --no-deps frontend
```

部署结果：

- `docker compose -f deployments/docker-compose.yml ps frontend`: `codescalpel-frontend` 使用 `code-scalpel:latest`，状态 Up。
- `curl http://192.168.67.3:3000/`: HTTP 200。

## 4. 症状级回归验证

执行：

```bash
CS_EMAIL="$(awk -F= '/NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL/ {print $2; exit}' deployments/docker-compose.yml)" \
CS_PASSWORD="$(awk -F= '/NEXT_PUBLIC_DEFAULT_LOGIN_PASSWORD/ {print $2; exit}' deployments/docker-compose.yml)" \
CS_SHOT_SUFFIX=after \
node agentic/tasks/202606040225-composer-diagram-preview-bugfix/diagram-preview-repro.cjs
```

修复后结果：

- overlay 已打开。
- `images = []`。
- `brokenImages = []`。
- `IMAGE_RESPONSES` 只有 `/brand-icon.png`，没有 `/diagrams/.../thumbnail` 请求。
- `CONSOLE_ERRORS = 0`。
- `<pre>` 仍显示 `flowchart TD A[开始] --> B{判断} ...`。
- 截图 `/tmp/composer-diagram-preview-after.png` 中右侧预览显示即时渲染出来的 Mermaid 图和源码块，没有破图。

## 5. 验收结论

- AC-1 真实复现：通过，修复前已记录 img DOM、network 404、console error。
- AC-2 预览不破图：通过，修复后无 img、无 brokenImages、截图无破图。
- AC-3 源码兜底：通过，源码 `<pre>` 保留。
- AC-4 无运行时错误：通过，console error 为 0。

任务验证闭环。
