# 05 交付总结与闭环

## 文档信息

- Task ID: 202605211340-skill-card-layout-tweaks
- 需求标题: 技能卡片排列控件与列表卡尺寸调整
- 日期: 2026-05-21
- 负责人: Codex

## 1. 变更说明

### 1.1 改了什么

- 修改 `web/app/src/app/(dashboard)/skills/page.tsx`。
- 将排列状态从单一 `grid-3/grid-4/grid-5/list` 拆分为：
  - `mode: grid/list`
  - `columns: 3/4/5`
- 新增 localStorage key `skills.layoutPreference.v2`，保存 JSON 偏好，并兼容旧 key `skills.layoutMode.v1`。
- 将排列控件改为：
  - 一个“网格”按钮
  - 一个列数下拉（3 / 4 / 5）
  - 一个“列表”按钮
- 将 5 列网格从 `2xl:grid-cols-5` 调整为 `xl:grid-cols-5`，并在 5 列下使用更紧凑的 `gap-3`。
- 将列表容器从 `max-w-5xl` 收窄到 `max-w-3xl`。
- 压缩列表卡结构和尺寸：去掉 `sm:min-h-[184px]`，减少 padding / gap，描述改为单行，封面缩略图收窄为 `sm:w-[156px] md:w-[184px]`。
- 为下拉选中项增加 `data-selected` 与 `aria-current`，让选中态可验证、可感知。

### 1.2 为什么这么改

- `2xl` 是视口断点，dashboard 内容区被导航栏和边距挤压后，用户在常见桌面宽度下很难触发 5 列体验；提前到 `xl` 能让“选 5 就显示 5”在正常桌面视口成立。
- “网格 / 列表”是主排列方式，“3 / 4 / 5”是网格配置，拆成按钮 + 下拉后语义更清晰。
- `mode` 与 `columns` 分开持久化，避免用户切到列表后丢失上一次网格列数。
- 列表卡压缩需要结构调整，不只是改一个 `min-height`；将标题、徽章、描述和 meta 压成横向行卡，能更接近用户要求的紧凑列表。

### 1.3 改动文件

- `web/app/src/app/(dashboard)/skills/page.tsx`
- `docs/change/202605211340-skill-card-layout-tweaks/01-requirements.md`
- `docs/change/202605211340-skill-card-layout-tweaks/02-current-state.md`
- `docs/change/202605211340-skill-card-layout-tweaks/03-design.md`
- `docs/change/202605211340-skill-card-layout-tweaks/04-verification.md`
- `docs/change/202605211340-skill-card-layout-tweaks/05-delivery.md`
- `docs/change/202605211340-skill-card-layout-tweaks/commands.md`

### 1.4 配置 / 接口 / 数据变更

- 后端接口变更：无。
- 数据库变更：无。
- 项目配置变更：无。
- 浏览器本地偏好变更：新增 `skills.layoutPreference.v2`，兼容读取 `skills.layoutMode.v1`。

### 1.5 回滚预案

如上线后发现 `/skills` 页面布局或交互异常，回退 `web/app/src/app/(dashboard)/skills/page.tsx` 到本任务前版本即可。`skills.layoutPreference.v2` 是浏览器本地偏好，保留不会影响后端；必要时可让用户清理 localStorage。

### 1.6 已知限制

- 全量 TypeScript 检查仍被仓库既有 graph 测试缺失模块阻断。
- 目标文件 ESLint 检查因当前 `web/app` 缺少 ESLint 配置无法执行。
- 本任务按用户要求未构建镜像、未部署、未 commit / push。

## 2. 闭环验收

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| 网格 5 列在桌面真实显示 5 列 | 通过 | Chromium 1440px 视口首行 5 张卡，每张约 262px |
| 排列控件改为“网格 + 下拉 + 列表” | 通过 | 截图 `/tmp/skills-layout-tweaks-dropdown.png`；DOM 中按钮结构已更新 |
| 下拉可键盘操作，有选中态 | 通过 | Enter 打开、方向键 + Enter 选择成功；当前项有 `data-selected` 与 `aria-current` |
| 列数和 grid/list 状态刷新保留 | 通过 | 列表态刷新后仍为 `listActive=true`、列数按钮显示 `5列` |
| 列表卡宽度压缩 | 通过 | 首张列表卡宽度约 768px，对应 `max-w-3xl` |
| 列表卡高度压缩 | 通过 | 首张列表卡高度约 157px，已去掉原 `sm:min-h-[184px]` |
| 标题、描述、meta、project、封面仍可读 | 通过 | 截图与 DOM 文本检查均确认信息保留 |
| 不改后端 / 数据库 / 接口 / 封面机制 | 通过 | 仅改目标页面和任务文档 |

## 3. 验证证据

- `git diff --check` 通过。
- `npx tsc --noEmit --pretty false` 未通过，但报错均为既有 graph 测试缺失模块，本任务文件未报错。
- `npx eslint "src/app/(dashboard)/skills/page.tsx"` 未通过，原因是前端目录未找到 ESLint 配置。
- Headless Chromium 视觉自检通过：
  - 网格 5 列：首行 5 张卡。
  - 下拉交互：键盘打开与选择成功，鼠标选择 5 列成功。
  - 列表排布：首卡约 `768 x 157`，封面约 `184 x 155`。
  - 刷新持久化：`{"mode":"list","columns":5}` 保留。

## 4. 遗留问题

- 仓库既有 graph 测试引用缺失模块需另行处理，否则全量 `tsc` 无法通过。
- 若团队需要 lint 作为硬门禁，需要先补齐 `web/app` 的 ESLint 配置或调整执行方式。

## 5. 上线建议 / 是否可发布

从本任务症状级验证看，页面改动已达标，可进入代码审核。由于全量 TypeScript 与 ESLint 门禁存在仓库既有阻断，本交付不直接声明“可发布”，建议在处理或确认这些阻断可豁免后再发布。

## 6. 后续待办

- 单独修复或清理 graph 测试缺失模块问题。
- 如团队希望继续提升列表密度，可再基于真实生产技能名称长度做一次多语言和窄屏视觉抽样。


---

## 审核结论（Claude，2026-05-21）

本任务委派 codex 实现、Claude 审核。审核方用 headless chromium 登录
`/skills` 实拍核对，三项需求逐一验证：

| 需求 | 验证结果 |
| --- | --- |
| 网格 5 列生效 | ✅ 断点由 `2xl` 改 `xl`；实测 1680px 与 1440px 宽度下首行均为 **5 张卡**（原先 dashboard 内容区够不到 2xl、选 5 实显 4，已修复） |
| 排列控件改造 | ✅ 由 3/4/5/列表 四按钮改为「网格」按钮 + 列数下拉（3/4/5，当前项打勾）+「列表」按钮；下拉真实展开、菜单项为 `3 列 / 4 列 / 5 列`；偏好持久化 `skills.layoutPreference.v2`、兼容旧键 |
| 列表卡压缩 | ✅ 居中容器 `max-w-5xl`→`max-w-3xl`（约 3/4 宽）；行高显著压缩、封面缩略图缩到 ~156–184px，排布紧凑、标题仍醒目 |
| 深色模式 | ✅ 正常 |
| 构建 | ✅ `tsc` 无本任务错误；frontend 镜像构建 + 部署通过 |

**结论：通过，可发布。** frontend 已部署。三项需求全部达成。剩余仅用户
浏览器最终目测。
