# 04 部署与验证

## 文档信息

- Task ID: 202605211238-skill-card-layout-modes
- 需求标题: 技能卡片标题强化与排列方式切换
- 日期: 2026-05-21
- 负责人: Codex

## 1. 验证范围

本次验证覆盖前端代码静态检查、改动差异检查和交付文档完整性。根据任务约束，本轮不执行 Docker 镜像构建、不部署、不执行 Git commit / push。浏览器症状级验证由审核方补充。

## 2. 构建 / 编译检查

| 验证项 | 命令 | 结果 | 说明 |
| --- | --- | --- | --- |
| TypeScript 全量静态检查（第一次） | `npx tsc --noEmit` | 未通过 | 发现本任务内 `SkillCard` props 解构漏掉 `layout`，同时暴露仓库既有 `src/__tests__/lib/*` 缺失 `_lib` 模块问题 |
| TypeScript 全量静态检查（修复后） | `npx tsc --noEmit --pretty false` | 未通过 | 本任务文件不再报错；剩余 5 个错误均为既有测试引用缺失模块：`graph/_lib/types`、`lodPolicy`、`worldLayout` |
| 差异空白检查 | `git diff --check` | 通过 | 未发现 trailing whitespace 或冲突标记 |

## 3. 单元测试

未执行单元测试。本任务为 `/skills` 页面展示与交互布局改动，没有新增独立业务函数；当前 TypeScript 全量检查已被仓库既有缺失模块阻断。建议审核方在修复或隔离既有测试路径后补跑相关测试。

## 4. 集成测试

未执行集成测试。本任务不修改后端、数据库、接口、鉴权、部署脚本或封面机制。

## 5. 核心场景冒烟验证

本地未启动浏览器进行症状级验证。根据任务约束，需审核方补充以下检查：

| 场景 | 审核方验证方式 | 预期结果 |
| --- | --- | --- |
| 技能标题一眼可见 | 打开 `/skills`，观察网格与列表卡片 | 技能名称位于封面顶部主视觉区域，字号和字重明显高于描述和 meta |
| 网格 3 / 4 / 5 切换 | 点击视图切换控件的 3、4、5 | 列表容器分别按 3、4、5 列响应式呈现；窄屏自动降列 |
| 列表视图 | 点击“列表” | 每行一张横向完整卡片，整体居中，未铺满整行 |
| 偏好持久化 | 选择任一模式后刷新页面 | 刷新后保留上次选择的排列方式 |
| 详情打开 | 点击任一卡片 | `SkillDetailModal` 正常打开 |
| 原信息保留 | 检查任一卡片 | 分类、模式、内置、project 标记和底部 meta 均保留 |
| 深色模式 | 切换系统或应用深色模式 | 标题、徽章、描述和 meta 均保持可读 |

## 6. 部署步骤记录

- 未构建 Docker 镜像。
- 未部署。
- 未执行 Git commit / push。

## 7. 实际验证结果记录

- 已完成代码层验证：
  - `git diff --check` 通过。
  - 修复后 `npx tsc --noEmit --pretty false` 不再出现本任务文件错误。
- 未完成项：
  - 全量 TypeScript 检查仍因仓库既有测试引用缺失模块而失败。
  - `npx eslint "src/app/(dashboard)/skills/page.tsx"` 因 `web/app` 当前找不到 ESLint 配置失败。
  - 浏览器症状级验证未执行，需审核方补充。

## 8. 验证结论

代码已完成本地静态层面的可交付检查，但因仓库既有 TypeScript 测试路径问题和缺少 ESLint 配置，无法给出全量检查通过结论。按照调试纪律，`05-delivery.md` 不写“可发布”，仅标记为“代码已就绪，等待审核方症状级验证”。

## 9. 返工验证记录（2026-05-21）

### 9.1 返工背景

审核方用 headless 浏览器实测发现，上一版把技能名称做成白色文字并压在浅色封面上，即使加了深色渐变蒙版，实际渲染仍是“白字 + 浅色封面”，标题对比度低，技能名称没有成为视觉主角。

本次返工的验证目标改为症状级视觉检查：标题必须脱离封面，使用深色 / 深色模式高亮文字，放在实心 `bg-card` 标题区域上；封面保持浅色清新，不再承载标题文字，也不加深色蒙版。

### 9.2 静态检查

| 验证项 | 命令 | 结果 | 说明 |
| --- | --- | --- | --- |
| 标题白字 / 深色蒙版残留检查 | `rg -n "text-white\|drop-shadow\|from-slate-950\|from-black\|bg-gradient-to\|absolute inset-0" "web/app/src/app/(dashboard)/skills/page.tsx"` | 通过 | 未找到匹配项，说明 `SkillCard` 中不再用白字压封面或深色 overlay 处理标题 |
| 空白字符检查 | `git diff --check` | 通过 | 未发现 trailing whitespace 或冲突标记 |
| TypeScript 全量静态检查 | `npx tsc --noEmit --pretty false` | 未通过 | 本任务文件无报错；仍被仓库既有 `src/__tests__/lib/*` 缺失 `graph/_lib/*` 模块问题阻断 |
| ESLint 目标文件检查 | `npx eslint "src/app/(dashboard)/skills/page.tsx"` | 未通过 | 当前 `web/app` 未发现 ESLint 配置文件，无法执行 lint |

### 9.3 浏览器视觉验证

本次启动本地 Next dev server：`http://localhost:3015`，使用 `puppeteer-core + /usr/bin/chromium` 访问 `/skills`。为避免依赖真实后端和账号状态，脚本在浏览器层拦截并模拟以下 API：

- `GET /api/v1/auth/me`
- `GET /api/v1/agent/skills`
- `GET /api/v1/projects`

脚本执行的症状级检查：

- 网格态截图：`/tmp/skills-grid-title-rework.png`
- 列表态截图：`/tmp/skills-list-title-rework.png`
- 列表深色态截图：`/tmp/skills-list-title-rework-dark.png`
- 网格深色态截图：`/tmp/skills-grid-title-rework-dark.png`
- 读取浏览器实际 computed style，核对标题颜色、标题区背景、字号、字重、封面元素子节点和封面文本。

浏览器断言结果：

| 场景 | 标题颜色 | 标题区背景 | 对比度 | 字号 / 字重 | 封面检查 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| 网格浅色 | `rgb(2, 6, 23)` | `rgb(255, 255, 255)` | 20.17:1 | 22px / 700 | 封面无子节点、无文字 | 通过 |
| 列表浅色 | `rgb(2, 6, 23)` | `rgb(255, 255, 255)` | 20.17:1 | 26px / 700 | 封面无子节点、无文字 | 通过 |
| 列表深色 | `rgb(248, 250, 252)` | `rgb(20, 20, 20)` | 17.61:1 | 26px / 700 | 封面无子节点、无文字 | 通过 |
| 网格深色 | `rgb(248, 250, 252)` | `rgb(20, 20, 20)` | 17.61:1 | 22px / 700 | 封面无子节点、无文字 | 通过 |

### 9.4 返工验证结论

本次返工已完成浏览器级视觉自检。网格态和列表态中，技能名称均位于实心卡片底色区域，标题对比度远高于 WCAG 常用正文门槛，且字号 / 字重明显高于描述和 meta。封面保持浅色插画，不再被深色蒙版压暗，也不再承载标题文字。

仍未改变的限制：

- 全量 `tsc` 仍被仓库既有 graph 测试缺失模块阻断。
- ESLint 仍因仓库缺少配置无法运行。
- 本轮按用户约束未构建 Docker 镜像、未部署、未执行 Git commit / push。
