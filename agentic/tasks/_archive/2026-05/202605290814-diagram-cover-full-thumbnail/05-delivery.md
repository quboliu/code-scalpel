# 05 交付总结与闭环

## 文档信息

- Task ID: 202605290814-diagram-cover-full-thumbnail
- 需求标题: diagram-sets 封面预览改为完整缩略
- 日期: 2026-05-29
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 将后端预渲染 SVG thumbnail 的 `<img>` 从 `object-cover` 改为 `object-contain`，并补上浅色背景，让 letterbox 留白更干净。
- 移除 GraphRenderer 实时渲染路径里的 `origin-top-left scale-[0.55]` 外层缩放，以及 `h-[182%] w-[182%]` 填充裁切 hack。
- 让 GraphRenderer 直接使用 `h-full w-full` 放进 16:9 封面框，复用其内部 `flex items-center justify-center` 与 SVG `max-w-full` 的 contain 行为。

### 2. 为什么这么改

- 当前封面裁切来自两条路径：`object-cover` 会为了填满框裁掉图像，GraphRenderer 外层 scale/fill hack 会以左上角为原点裁掉右侧或下侧内容。
- 方案 A 要求完整缩略整张图，允许 letterbox 留白，因此两条路径都必须改成 contain 逻辑。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/workbench/draw/components/library/DiagramCard.tsx` | 修改 | 调整 thumbnail `<img>` 与 GraphRenderer 实时渲染路径的封面展示 CSS |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 否
- 详情: 未修改配置。

#### 4.2 接口变更

- 是否有: 否
- 详情: 未修改前后端接口。

#### 4.3 数据变更

- 是否有: 否
- 详情: 未修改数据库、迁移或缩略图生成数据。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要普通前端视觉回滚预案即可。

#### 5.2 回滚方式

- 回滚 `DiagramCard.tsx` 中本次 CSS/结构变更，或执行单文件 git revert。

### 6. 已知限制

- 当前 worktree 没有安装 `web/app/node_modules`，因此 lint / typecheck / build 无法完成。
- 视觉症状级验收未在浏览器中执行；需部署后在 `/diagram-sets` 由人工确认各引擎封面完整 fit、居中、无裁切。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 后端预渲染 SVG `<img>` 从裁切改成 contain | 已完成 | `object-cover` 已改为 `object-contain`，并加入浅色背景 |
| GraphRenderer 实时渲染路径去掉裁切 hack | 已完成 | 已移除 `scale-[0.55]`、`origin-top-left`、`h-[182%] w-[182%]` |
| 不改后端缩略图生成 | 已完成 | 未触碰后端代码 |
| 不改卡片宽高比/整体布局 | 已完成 | 保留 `aspect-[16/9]` 与卡片外层结构 |
| 不碰 excalidraw/drawio 占位符路径 | 已完成 | `placeholder` 逻辑未改 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| `/diagram-sets` 封面显示完整整图 | 待人工验收 | 代码逻辑已改为 contain；需部署后浏览器确认 |
| 竖长图、宽扁图完整 fit，居中，不裁切 | 待人工验收 | 两条裁切路径已移除；需真实数据视觉确认 |
| workbench/draw 图库卡片视觉不退化 | 待人工验收 | 共享组件已按最小范围调整；需浏览器确认 |
| 编译检查通过 | 未完成 | 缺少 `node_modules` 导致 lint/typecheck/build 无法执行完成 |

### 9. 验证证据汇总

- `git diff --check` 通过，无空白错误。
- `npm run lint` 失败输出: `sh: 1: next: not found`。
- `./node_modules/.bin/tsc --noEmit` 失败输出: `No such file or directory`。
- `npm run build` 失败输出: `sh: 1: next: not found`。
- 未运行 docker / docker compose。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 当前 worktree 缺少 `node_modules` | 无法完成 lint/typecheck/build | 是，发布前需补验 | 在依赖完整环境补跑 `npm run lint`、`npm run build` 与项目采用的类型检查命令 |
| 未做浏览器症状级验收 | 无法确认真实卡片视觉 | 是，发布前需补验 | 部署到安全环境后打开 `/diagram-sets` 检查 mermaid/graphviz/d2/plantuml 封面完整 fit |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 暂不直接发布。
- 发布条件: 在依赖完整环境完成 lint/typecheck/build，并由人工完成 `/diagram-sets` 视觉症状级验收。
- 灰度建议: 这是单组件前端视觉变更，可随普通前端发布；发布后优先检查图形模板列表与 workbench/draw 图库。
- 监控观察点: 前端构建结果、浏览器控制台 GraphRenderer 错误、`/diagram-sets` 卡片封面是否出现异常空白或裁切。

### 12. 后续待办

- 在依赖完整环境补跑 `npm run lint`、`npm run build` 与类型检查。
- 部署后由人工在 `/diagram-sets` 做视觉症状级验收。

### 13. 最终结论

- 本次任务是否闭环: 代码实施已闭环，验证未完全闭环。
- 如未闭环，阻塞点: 当前 worktree 缺少前端依赖且网络受限，无法完成 lint/typecheck/build；视觉症状级验收需部署后由人工执行。
