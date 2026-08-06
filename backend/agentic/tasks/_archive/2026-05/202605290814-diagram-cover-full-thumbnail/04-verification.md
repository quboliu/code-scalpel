# 04 部署与验证

## 文档信息

- Task ID: 202605290814-diagram-cover-full-thumbnail
- 需求标题: diagram-sets 封面预览改为完整缩略
- 日期: 2026-05-29
- 执行人: Codex
- 部署环境: 本地 git worktree，分支 `fix/diagram-cover-full-thumbnail`

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| lint | `npm run lint`（在 `web/app`） | 失败 | 当前 worktree 未安装 `node_modules`，`next` 命令不存在 |
| typecheck | `./node_modules/.bin/tsc --noEmit`（在 `web/app`） | 失败 | 当前 worktree 未安装 `node_modules`，本地 `tsc` 不存在 |
| typecheck 尝试 | `npm exec --no-install -- tsc --noEmit`（在 `web/app`） | 失败 | npm 未使用本地二进制，尝试访问 registry；受网络限制返回 `EAI_AGAIN` |
| build | `npm run build`（在 `web/app`） | 失败 | 当前 worktree 未安装 `node_modules`，`next` 命令不存在 |
| diff 检查 | `git diff --check` | 通过 | 无空白错误 |

## 2. 实际输出摘录

### 2.1 `npm run lint`

```text
> code-scalpel-web@0.1.0 lint
> next lint

sh: 1: next: not found
```

### 2.2 `npm exec --no-install -- tsc --noEmit`

```text
npm warn Unknown cli config "--install". This will stop working in the next major version of npm.
npm error code EAI_AGAIN
npm error syscall getaddrinfo
npm error errno EAI_AGAIN
npm error request to https://registry.npmjs.org/tsc failed, reason: getaddrinfo EAI_AGAIN registry.npmjs.org
npm error Log files were not written due to an error writing to the directory: /home/quboliu/.npm/_logs
npm error You can rerun the command with `--loglevel=verbose` to see the logs in your terminal
```

### 2.3 `./node_modules/.bin/tsc --noEmit`

```text
/bin/bash: line 1: ./node_modules/.bin/tsc: No such file or directory
```

### 2.4 `npm run build`

```text
> code-scalpel-web@0.1.0 build
> next build

sh: 1: next: not found
```

### 2.5 `git diff --check`

```text
无输出，退出码 0。
```

## 3. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 后端预渲染 SVG thumbnail | `<img>` 在 16:9 封面框内完整 contain，居中，不裁切 | 代码已从 `object-cover` 改为 `object-contain`，并加入浅色背景；未部署浏览器验收 | 待人工视觉验收 |
| 前端 GraphRenderer 实时渲染 | 不再使用左上角 scale/fill 裁切 hack，直接在封面框内 contain 居中 | 代码已移除 `scale-[0.55]` 与 `h-[182%] w-[182%]`；未部署浏览器验收 | 待人工视觉验收 |
| excalidraw / drawio 占位符 | 不变更 | 本次未改占位符路径 | 通过代码核对 |

## 4. 部署步骤记录

- 未部署。
- 按任务约束，未运行 `docker` / `docker compose` / compose recreate。

## 5. 实际验证结果

### 5.1 成功项

- 已按方案 A 完成单文件改动，范围仅限 `DiagramCard.tsx`。
- `git diff --check` 通过。
- 未触碰后端缩略图生成、卡片宽高比、整体布局、excalidraw/drawio 占位符路径。

### 5.2 失败项

- `npm run lint`、`npm run build`、本地 `tsc --noEmit` 未能完成，原因是当前 worktree 的 `web/app/node_modules` 不存在。
- `npm exec --no-install -- tsc --noEmit` 触发 registry 访问并因网络受限失败；未取得有效类型检查结果。

### 5.3 无法验证项

- 原因: 当前 worktree 缺少前端依赖，且网络受限，无法安装依赖后完成 lint / typecheck / build。
- 风险: 不能在本次执行中确认 Next.js lint、TypeScript、生产构建是否完全通过。
- 替代验证: 完成 `git diff --check` 与目标文件 diff 核对；视觉症状级验收需部署到安全环境后由人打开 `/diagram-sets` 确认。

## 6. 验证结论

- 是否满足上线前最小验证要求: 未完全满足，编译链路受本地依赖缺失阻塞。
- 是否存在阻塞: 存在验证阻塞；代码改动本身已按方案 A 完成，发布前需在依赖完整的环境补跑 `npm run lint`、`npm run build`，以及项目采用的类型检查命令。

## 7. 落地部署补充验证（主控 agent 在主仓 main 上执行）

worktree 因缺 node_modules 没跑通的编译验证，已在 docker 镜像构建阶段补齐：

- 已 ff 合入 main（commit `ccc2197`），worktree 与已合并分支已清理。
- `ops/rebuild.sh frontend` 重建前端镜像 `code-scalpel:latest` 并 `--no-deps --force-recreate` 热替换容器（未碰 DB / 其他服务）：
  - 镜像内 `npm run build`（`next build` 14.2.35）**成功** → 等于补齐了 worktree 没跑成的 TS 类型检查 + 生产构建。
  - 容器 `codescalpel-frontend` 重新 Started，`0.0.0.0:3000->3000`。
  - `curl http://192.168.67.3:3000/` 返回 **HTTP 200**。
- 部署产物核验（docker exec 进容器 grep `.next/`）：
  - `object-contain` 已出现在 `diagram-sets/page-*.js` 生产 chunk → 新代码已生效。
  - 旧的 `scale-[0.55]` 填充裁切 hack 在 `.next/` 中**已完全消失** → 裁切路径已移除。

### 仍待人工的症状级验收

`/diagram-sets` 属鉴权后台路由，无头截图需注入会话 token，未在本次自动完成。最终「封面是否刚好完整呈现整张图、居中、不裁切」需由用户在浏览器打开 `http://192.168.67.3:3000/diagram-sets` 目视确认各引擎（mermaid/graphviz/d2/plantuml）封面效果。
