# 03 方案设计

## 文档信息

- Task ID: 202605211340-skill-card-layout-tweaks
- 需求标题: 技能卡片排列控件与列表卡尺寸调整
- 日期: 2026-05-21
- 负责人: Codex

## 1. 设计目标

- 把“排列类型”和“网格列数”拆开，让控件语义变成“网格 / 列表”两个主入口。
- 在 dashboard 常见桌面内容宽度下，用户选择 5 列时实际渲染 5 列。
- 保留上一轮标题强化、卡片详情点击、徽章、project、meta、封面和深色模式。
- 列表卡变成更紧凑的横向行卡，减少纵向和横向占用。
- 完成可复现的 headless Chromium 视觉验证。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保留单一 `layoutMode`，只把 5 列从 `2xl` 改到 `xl` | 改动最小 | 无法满足“一个网格按钮 + 下拉”的控件结构，也不能同时记住列表态和网格列数 | 否 |
| B | 拆成 `layoutMode: grid/list` 与 `gridColumns: 3/4/5`，使用 Radix DropdownMenu 选列数 | 语义清晰，可兼容旧偏好；下拉键盘、focus 和 selected 状态由 Radix 支撑 | 代码改动略多 | 是 |
| C | 使用原生 `<select>` 选列数 | 可访问性基础好，代码少 | 视觉 hover / selected 控制较弱，与当前圆角按钮组不够一致 | 否 |

## 3. 最终方案

### 3.1 状态与持久化

- 新增类型：
  - `SkillLayoutMode = 'grid' | 'list'`
  - `SkillGridColumns = 3 | 4 | 5`
- 新 localStorage key 使用 `skills.layoutPreference.v2`，保存 JSON：

```json
{"mode":"grid","columns":5}
```

- 读取时兼容旧 key `skills.layoutMode.v1` 的字符串值：
  - `grid-3/grid-4/grid-5` 转为 `mode=grid` 与对应列数。
  - `list` 转为 `mode=list`，列数保留默认 3。
- 写入时同时保存 mode 与 columns，避免切到列表后丢失网格列数。

### 3.2 网格断点

- 5 列不再使用 `2xl:grid-cols-5`。
- 计划使用：
  - 3 列：`grid gap-5 sm:grid-cols-2 lg:grid-cols-3`
  - 4 列：`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`
  - 5 列：`grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5`
- 选择理由：
  - `xl` 对应 1280px 视口，扣除 dashboard 侧栏后内容区更容易达到 5 列可用宽度。
  - `gap-3` 为 5 列减轻横向挤压。
  - `lg` 先显示 4 列，避免中等宽度过早挤成 5 列。

### 3.3 排列控件

- 控件结构：
  - “网格”按钮：切换到网格态，按钮内显示 grid 图标与“网格”。
  - 列数下拉：显示当前 `3列/4列/5列`，选择任一项后切换到网格态并更新列数。
  - “列表”按钮：切换到列表态。
- 使用现有 `DropdownMenu` 组件，列数菜单项提供：
  - `onSelect` 更新列数。
  - 当前项显示 `Check` 图标和 active 背景。
  - Radix 默认支持键盘打开、上下选择、Enter 选中、Esc 关闭。

### 3.4 列表卡尺寸

- 列表容器从 `max-w-5xl` 收窄为 `max-w-3xl`，接近上一版宽度 3/4。
- 列表卡去掉 `sm:min-h-[184px]`，改为更紧凑的横向布局。
- 计划样式：
  - 外层 gap 从 `gap-4` 降为 `gap-3`。
  - 信息区 padding 从 `p-4 sm:p-5` 降为 `p-3 sm:p-4`。
  - 标题从列表原 `text-2xl sm:text-[26px]` 下调到 `text-xl sm:text-[22px]`，仍高于描述和 meta。
  - 描述从 `line-clamp-3` 降为 `line-clamp-2`，`leading-6` 降为 `leading-5`。
  - 底部间距从 `mt-4 pt-3` 降为 `mt-3 pt-2.5`。
  - 右侧封面从 `sm:w-[280px]` 降为约 `sm:w-[156px] md:w-[184px]`，高度用 `min-h-[112px] sm:min-h-0` 与横向卡高度对齐。
- 小屏仍允许纵向堆叠，避免内容过窄。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | 拆分排列状态与网格列数 | 支持同时持久化 grid/list 与 3/4/5 |
| 代码 | 新增旧偏好兼容解析 | 兼容上一轮 `skills.layoutMode.v1` |
| 代码 | 控件改为网格按钮 + 列数下拉 + 列表按钮 | 减少主入口数量，保留键盘可访问性 |
| 代码 | 调整 `getSkillGridClass` | 5 列从 `2xl` 提前到 `xl` |
| 代码 | 压缩列表容器和卡片尺寸 | `max-w-3xl`、更小 padding、描述行数、封面宽度 |
| 文档 | 新增 01 至 05 与 commands.md | 满足强制工作流 |

## 5. 接口 / 数据结构 / 配置变更

- 接口变更：无。
- 服务端数据结构变更：无。
- 数据库变更：无。
- 配置变更：无。
- 浏览器本地偏好：
  - 新增 `skills.layoutPreference.v2`。
  - 读取兼容旧 `skills.layoutMode.v1`。

## 6. 兼容性影响

- 后端兼容：不影响任何服务端 API。
- 旧 localStorage 兼容：旧字符串偏好可迁移到新状态。
- 前端视觉兼容：小屏继续响应式降级，不强行固定 5 列。
- 回滚兼容：回滚页面文件即可恢复上一版行为；新 localStorage key 可留存，不影响服务端。

## 7. 回滚方案

### 7.1 回滚条件

- `/skills` 页面无法渲染。
- 排列控件无法操作或 localStorage 异常阻断页面。
- 5 列、列表压缩导致严重布局错乱。

### 7.2 回滚步骤

1. 回退 `web/app/src/app/(dashboard)/skills/page.tsx` 到本任务前版本。
2. 保留或清理 `skills.layoutPreference.v2`，页面会回到旧 key 读取逻辑。
3. 保留本任务文档作为未发布或已回滚记录。

### 7.3 回滚影响

- 回滚后失去本次控件简化、5 列断点修复和列表卡压缩。
- 不影响后端、数据库、接口或封面资源。

## 8. 验证方案

### 8.1 静态检查

- 执行 `npx tsc --noEmit --pretty false` 或项目等效 TypeScript 检查。
- 执行 `git diff --check` 检查空白字符和冲突标记。

### 8.2 视觉与交互验证

- 启动本地 Next dev server，不构建镜像、不部署。
- 使用 `puppeteer-core + /usr/bin/chromium` 访问 `/skills`。
- 如本地后端不可用，则在浏览器层模拟登录、技能列表和项目列表 API。
- 验证项：
  - 设置 5 列后，读取首行卡片位置，确认同一行有 5 张卡。
  - 打开列数下拉，确认菜单可见，选择 4 / 5 后状态更新。
  - 切换列表，确认容器宽度约 `max-w-3xl`，卡片高度明显小于上一版，标题、描述、meta、project、封面排布正常。
  - 刷新后确认 mode 与 columns 仍保留。

## 9. 设计结论

本任务可在 `/skills` 页面内完成，风险集中在响应式视觉和 localStorage 偏好兼容。按方案实施后可满足用户三点修改要求，不需要后端、接口、数据库、部署脚本或封面资源变更。

