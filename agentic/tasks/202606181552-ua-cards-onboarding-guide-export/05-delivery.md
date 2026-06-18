# 05 交付总结与闭环

## 文档信息

- Task ID: 202606181552-ua-cards-onboarding-guide-export
- 需求标题: Cards 视图补齐 UA onboarding guide 导出
- 日期: 2026-06-18
- 负责人: Codex

## 第一部分：变更说明

### 1. 改了什么

- 新增 Cards onboarding guide Markdown 生成能力。
- 在 Cards 导出菜单新增“导读 Markdown”下载项。
- 补齐中英文文案和导出 payload 单测。

### 2. 为什么这么改

UA 插件源码中有 `onboard-builder`，用于把知识图谱转成新人导读文档。Cards 视图此前只有 UI 导览和机器格式导出，缺少整图级、人类可读、可交给大模型的 Markdown 导读。本任务把该能力映射到现有 Cards 模型，并保持纯前端、纯函数实现。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `cardsExportPayloads.ts` | 修改 | 新增 onboarding Markdown 生成函数和辅助格式化逻辑 |
| `CardsExportMenu.tsx` | 修改 | 新增 Markdown 导出 handler 与菜单项 |
| `locales.ts` | 修改 | 新增导出菜单和导读 Markdown 中英文文案 |
| `ua-cards-export-menu.test.ts` | 修改 | 增加 onboarding guide Markdown 单测 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 否。
- 详情: 无。

#### 4.2 接口变更

- 是否有: 否。
- 详情: 无。

#### 4.3 数据变更

- 是否有: 否。
- 详情: 无。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

是，按任务设计文档执行。

#### 5.2 回滚方式

回滚本任务提交并重新部署前端。

### 6. 已知限制

- 当前导读基于确定性图谱统计生成，不调用 LLM。
- 为保证可读性，文件、热点和关系摘要有上限，超出部分会在 Markdown 中说明省略数量。

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 生成 UA 风格导读 Markdown | 是 | 输出包含项目概览、架构层、推荐导览、文件地图、复杂度热点、关系摘要 |
| 导出菜单入口 | 是 | 真实浏览器中可见“导读 Markdown” |
| 中英文文案 | 是 | 新增 zh/en locale |
| 验证与部署 | 是 | 已部署到 3000 并通过浏览器冒烟 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 是 | Vitest 断言 Markdown 章节、文件、符号、关系摘要 |
| AC-2 | 是 | 真实浏览器菜单含“导读 Markdown” |
| AC-3 | 是 | Vitest、tsc、lint、build 通过 |
| AC-4 | 是 | 3000 Cards 页面 console error 0 |

### 9. 验证证据汇总

- `npm run test -- ua-cards-export-menu.test.ts`: 通过。
- `npx tsc --noEmit`: 通过。
- `npm run lint`: 通过，仅既有 warning。
- `npm run build`: 通过，仅既有 warning。
- `scripts/deploy-frontend-cached.sh`: 通过，复用 deps image。
- `curl -I .../graph?view=cards`: HTTP 200。
- `frontend-verify`: 导出菜单可见“导读 Markdown”，console error 0。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 首次浏览器会显示 onboarding overlay | 自动化验证需先关闭 overlay | 否 | 这是既有产品行为，验证脚本按真实用户路径处理 |
| Node 18 engine warning | 构建日志有历史 warning | 否 | 后续单独评估 Node 20/22 升级 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 是。
- 发布条件: 已部署到 3000。
- 灰度建议: 无需灰度，前端新增菜单项，可回滚。
- 监控观察点: 浏览器 console error、导出菜单点击反馈。

### 12. 后续待办

- 可把 onboarding guide 接入命令面板。
- 可增加“复制导读上下文”而不只下载 Markdown。
- 可继续对标 UA `context-builder` 的搜索查询级 Chat context。

### 13. 最终结论

- 本次任务是否闭环: 是。
- 如未闭环，阻塞点: 无。
