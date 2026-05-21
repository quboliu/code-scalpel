# 04 部署与验证

## 文档信息

- Task ID: 202605211340-skill-card-layout-tweaks
- 需求标题: 技能卡片排列控件与列表卡尺寸调整
- 日期: 2026-05-21
- 负责人: Codex

## 1. 验证范围

本次验证覆盖 `/skills` 页面前端代码、排列控件交互、网格 5 列实际渲染、列表卡压缩后的视觉排布，以及交付文件完整性。按用户约束，本任务未构建 Docker 镜像、未部署、未执行 `git commit` 或 `git push`。

## 2. 构建 / 编译检查

| 验证项 | 命令 | 结果 | 说明 |
| --- | --- | --- | --- |
| TypeScript 全量静态检查 | `npx tsc --noEmit --pretty false` | 未通过 | 本任务文件无报错；检查被仓库既有 `src/__tests__/lib/*` 引用缺失 `graph/_lib/*` 模块阻断 |
| 空白字符与冲突标记检查 | `git diff --check` | 通过 | 未发现 trailing whitespace 或冲突标记 |
| ESLint 目标文件检查 | `npx eslint "src/app/(dashboard)/skills/page.tsx"` | 未通过 | 当前 `web/app` 未找到 ESLint 配置文件，无法执行 lint |

### 2.1 TypeScript 阻断详情

`npx tsc --noEmit --pretty false` 失败项均为既有 graph 测试模块缺失：

- `src/__tests__/lib/graph-types.test.ts` 缺少 `@/app/(dashboard)/codesets/[id]/graph/_lib/types`
- `src/__tests__/lib/lod-policy.test.ts` 缺少 `graph/_lib/lodPolicy` 与 `graph/_lib/types`
- `src/__tests__/lib/world-layout.test.ts` 缺少 `graph/_lib/worldLayout` 与 `graph/_lib/types`

本任务修改的 `web/app/src/app/(dashboard)/skills/page.tsx` 未出现在 TypeScript 报错中。

## 3. 单元测试

未新增或执行单元测试。本任务为展示布局与浏览器交互改动，核心风险在响应式视觉、下拉交互和 localStorage 偏好恢复，已用 headless Chromium 做症状级验证。

## 4. 集成测试

未执行后端集成测试。本任务不修改后端、数据库、接口、鉴权、封面机制或部署脚本。

## 5. 核心场景视觉 / 冒烟验证

### 5.1 验证环境

- 本地 Next dev server：`http://localhost:3016`
- 浏览器：`puppeteer-core + /usr/bin/chromium`
- 视口：`1440 x 1000`
- API 处理：浏览器层模拟 `GET /api/v1/auth/me`、`GET /api/v1/agent/skills`、`GET /api/v1/projects`
- 截图：
  - `/tmp/skills-layout-tweaks-grid-5.png`
  - `/tmp/skills-layout-tweaks-dropdown.png`
  - `/tmp/skills-layout-tweaks-list.png`

### 5.2 验证结果

| 场景 | 方法 | 实际结果 | 结论 |
| --- | --- | --- | --- |
| 网格 5 列实际生效 | localStorage 设置 `{ mode: "grid", columns: 5 }` 后打开 `/skills`，读取首行卡片坐标 | 首行卡片数为 5；每张宽度约 262px | 通过 |
| 下拉可键盘操作 | 聚焦列数按钮，按 Enter 打开，方向键移动，Enter 选择 | 菜单项为 `3 列 / 4 列 / 5 列`；键盘选择后按钮变为 `3列`，localStorage 变为 `columns: 3` | 通过 |
| 下拉选中态 | 打开列数下拉后读取 `data-selected` 与 `aria-current` | 当前项唯一标记为 `data-selected="true"`、`aria-current="true"` | 通过 |
| 鼠标选择 5 列 | 点击下拉第三项 | 按钮显示 `5列`，localStorage 变为 `{ mode: "grid", columns: 5 }` | 通过 |
| 列表卡压缩 | 点击“列表”后读取首张列表卡尺寸和封面尺寸 | 首卡约 `768 x 157`；封面约 `184 x 155`；project 与 meta 仍可见 | 通过 |
| 刷新持久化 | 列表态且列数为 5 时刷新页面 | “列表”按钮 `aria-pressed=true`，列数按钮仍显示 `5列`，localStorage 为 `{ mode: "list", columns: 5 }` | 通过 |
| 人工截图检查 | 查看三张截图 | 网格 5 列、下拉菜单、紧凑列表卡均排布正常，标题仍醒目 | 通过 |

## 6. 部署步骤记录

- 未构建 Docker 镜像。
- 未部署。
- 未执行 Git commit / push。
- 本地 dev server 仅用于视觉验证，验证结束后已停止。

## 7. 实际验证结论

本任务核心症状级验证通过：5 列在桌面视口真实渲染为 5 列；排列控件变为网格按钮、列数下拉、列表按钮；列表卡已压缩并保持信息可读。全量 TypeScript 与 ESLint 未能给出绿色结论，原因分别是仓库既有 graph 测试引用缺失模块、当前前端目录缺少 ESLint 配置。

