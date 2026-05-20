# 部署与验证

## 文档信息

- Task ID: 202605201047-draw-markmap-engine
- 日期: 2026-05-20

## 一、验证范围说明

本任务在隔离 git worktree 中完成。按任务约定**禁止运行 `docker compose`**，部署级
浏览器冒烟（EngineSelector 选中、预览渲染、模板注入、导出、错误降级）由主 agent 集成
到 main 后统一在浏览器执行。本文记录代码级 / 构建级验证结果。

## 二、后端验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 编译检查 | `go build ./...` | ✅ 通过 |
| 静态检查 | `go vet ./...` | ✅ 通过 |
| diagramsets 单测 | `go test ./pkg/diagramsets/...` | ✅ 通过（含新增 markmap tagger / style_features case）|
| drawtools 单测 | `go test ./pkg/agent/tools/drawtools/...` | ✅ 通过 |

后端改动说明：

- `pkg/api/diagramset/dto.go`：`CreateDiagramSetRequest.Engine` 与
  `SearchDiagramSetRequest.Engine` 的 `oneof` 校验放宽，多接受 `markmap`。
- `pkg/agent/tools/drawtools/prompts.go`：`SupportedEngines` 加 `markmap`；
  `EngineCheatsheet` 加 `case "markmap"` → 新增 `cheatMarkmap` 速查常量。
- `pkg/diagramsets/tagger.go`：`detectChartType` 加 `case "markmap"` → 返回 `mindmap`。
- `pkg/diagramsets/style_features.go`：`ExtractStyleFingerprint` 加 `case "markmap"`，
  新增 `markmapStyleFingerprint`（统计标题最大深度 + 列表项数）。
- 测试：`tagger_test.go` / `style_features_test.go` 各补 1 条 markmap case，已通过。

## 三、前端验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 依赖安装 | `npm install markmap-lib@^0.18.12 markmap-view@^0.18.12 markmap-common@^0.18.9` | ✅ 通过 |
| 生产构建 + 全量类型检查 | `npm run build`（next build） | ✅ `✓ Compiled successfully`，类型检查与 ESLint 通过 |
| 模块解析冒烟 | `node -e "import('markmap-lib/no-plugins')..."` | ✅ Transformer.transform 产出正确树，markmap-view.Markmap.create 存在 |

构建过程修复点（首次构建暴露）：

- `next build` 类型检查报 `DiagramLibrary.tsx` 的 `ENGINE_TINT: Record<RegisteredEngineId,
  string>` 缺 `markmap` 键。这是 `RegisteredEngineId` 联合类型扩展后，所有
  `Record<RegisteredEngineId, ...>` 穷举映射都必须补 markmap。已补齐三处：
  - `components/DiagramLibrary.tsx` 的 `ENGINE_TINT`
  - `components/layout/TopToolbar.tsx` 的 `ENGINE_CHIP`
  - `components/library/DiagramCard.tsx` 的 `ENGINE_TINT`（虽是 `Record<string,string>`
    不强制，仍补齐以保持配色一致）
  补齐后第二次 `npm run build` 通过。

依赖版本实测：

- `markmap-lib@0.18.12`
- `markmap-view@0.18.12`
- `markmap-common@0.18.9`（该包 npm 上最新即 0.18.9，无 0.18.12；它是 markmap-lib /
  markmap-view 的 peer dependency，peer range 为 `*`，0.18.9 满足）

## 四、模块级冒烟（Node 环境，非浏览器）

```text
$ node -e "import('markmap-lib/no-plugins') ... transform('# Root\n## A\n- x\n- y\n## B')"
transform OK, root children: 2 root content: Root
markmap-view OK, has create: function
```

证明：

- `markmap-lib/no-plugins` 子路径导出可被 Node ESM 解析（即 next webpack 也能解析）。
- `Transformer.transform` 把 Markdown 正确解析成思维导图数据树（`# Root` 为根，
  `## A` / `## B` 为两个一级分支）。
- `markmap-view` 的 `Markmap.create` 静态方法存在，签名符合预期。

`renderClient` 的离屏 SVG 渲染依赖浏览器 DOM（`getBBox` 文本测量），Node 环境无法直接
跑，留待主 agent 浏览器冒烟。

## 五、待集成后由主 agent 执行的部署级冒烟

以下为症状级验证清单，需在浏览器里逐条确认（与 01-requirements.md 验收标准对应）：

1. `/draw` 页面 EngineSelector 出现 `Markmap` 选项（BrainCircuit 图标），可点击切换。
2. 切到 markmap：编辑器载入默认 Markdown，预览面板渲染出思维导图 SVG。
3. Monaco 编辑器对 markmap 源码标题 `#` / 列表 `-` 有高亮（非纯黑 plaintext）。
4. DiagramLibrary 模板浏览器里有「思维导图（markmap）」卡片，点击注入后正常渲染。
5. 导出菜单可把 markmap 导出为 SVG；PNG / PDF 走 `lib/export.ts` 统一链路。
6. 故意写非法 Markdown / 清空源码：预览面板显示错误提示文案，不白屏 / 不崩。
7. 切回 mermaid / d2 等其它引擎，行为不受影响（回归）。

## 六、风险与替代验证

- 风险：`renderClient` 离屏渲染未做浏览器实测。缓解：实现严格按 markmap-view 官方
  `Markmap.create` + `fit()` API，`fit()` 是 Promise 已 await；离屏宿主 attach 到
  `document.body` 满足 `getBBox` 要求；异常全部向上抛由 PreviewPanel 既有 try/catch
  降级。模块解析与 transform 已冒烟通过。最终症状级验证由主 agent 浏览器执行。
- 本任务无数据库 / 生产配置 / 部署脚本变更，无部署风险。

## 集成阶段验证（主 agent 于 2026-05-20 补充）

三任务并行完成后由主 agent 合并到 main 并统一构建部署：

- 合并：本任务分支 cherry-pick 至 main（commit `1644e85`）。`package.json` 与
  doc-md-diagram-rendering 任务同时新增 markmap 依赖，合并时取并集
  （markmap-common / markmap-lib / markmap-view）。集成时发现宿主机 npm 11 重生成
  `package-lock.json` 误升级 `sass` 引入 `@parcel/watcher`，致 Docker node:18
  `npm ci` 报 EBADPLATFORM；已恢复旧 lock 并在 node:18 环境仅补 markmap 三包修复。
- 构建：后端 `go build ./...` + `go vet ./...` 通过；前端 Docker `npm ci` +
  `next build` 通过；server / worker / frontend 三镜像构建成功并部署。
- 冒烟：`/draw` 页面 HTTP 200。
- 待用户浏览器确认：引擎选择器中选中 markmap、代码编辑、思维导图预览渲染、模板注入。
