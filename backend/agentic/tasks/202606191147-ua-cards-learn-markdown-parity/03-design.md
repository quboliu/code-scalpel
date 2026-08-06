# 03 方案设计

## 文档信息

- Task ID: 202606191147-ua-cards-learn-markdown-parity
- 需求标题: Cards Learn 面板 Markdown 渲染对齐 UA
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 让 active tour description 与 UA 原生一样支持 Markdown。
- 样式约束适配 Cards 侧栏，不引入布局抖动。
- 使用现有依赖和现有测试体系完成闭环。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 Learn 面板中引入 `ReactMarkdown` 并覆写核心元素样式 | 与 UA 源码一致，改动小，能力完整 | 需补充 CSS module | 是 |
| B | 自写简单 Markdown parser | 可控范围小 | 重造轮子，容易遗漏语义和安全细节 | 否 |
| C | 保持纯文本，仅预处理少量标记 | 改动极小 | 无法对齐 UA 原生能力 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 active tour description 渲染位置使用 `ReactMarkdown`。
- 禁用 HTML 原文能力的默认安全姿态保持不变，不引入 rehype raw。
- 为 p、strong、code、ul、ol、li 增加 `.learnMarkdown` 范围内样式。
- 在 Learn 面板对标测试中加入 controlled tour step，断言 strong、code、list 的 DOM 语义。

### 3.2 选择理由

- UA 原生实现也是 ReactMarkdown，方案 A 的行为最接近参考项目。
- 当前项目依赖已存在，实施风险低。
- 范围只影响 Learn active step 内容，不会改变 Cards 画布、筛选、文件树、Knowledge 面板。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Learn Markdown 渲染 | AFK | — | 1, 2 | 组件测试断言 Markdown DOM |
| S-2 | 构建部署验证 | AFK | S-1 | 1, 2 | 前端测试、构建、3000 冒烟 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Learn active step description 渲染方式 | 从纯文本 p 改为 ReactMarkdown |
| 接口 | 无 | 不改变 props 和 API |
| 配置 | 无 | 不新增依赖 |
| 部署 | 前端重新部署 | 更新 3000 前端构建 |
| 文档 | 任务文档 | 记录需求、设计、验证与交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无
- 请求: 无
- 响应: 无
- 兼容性: 保持兼容

### 6.2 数据结构变更

- 无。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 纯文本 description 会以普通段落渲染。
- 前端兼容: DOM 层级有变化，但测试 ID 和控制按钮不变。
- 数据兼容: 无影响。
- 部署兼容: 仅需前端构建。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| Markdown 列表撑破侧栏 | UI 不规整 | 限制字体、间距、overflow | 前端冒烟截图 |
| description 中包含 HTML | 安全面扩大 | 不启用 raw HTML 插件 | 构建与人工检查依赖 |

## 9. 回滚方案

### 9.1 回滚条件

- Learn 面板 active step 无法正常渲染。
- 前端构建或关键测试失败且无法快速修复。

### 9.2 回滚步骤

1. 回退本任务 commit。
2. 重新构建并部署前端。
3. 重新执行 Learn 面板测试。

### 9.3 回滚影响

- Learn 面板恢复纯文本 description，其他 Cards 功能不受影响。

## 10. 验证方案

### 10.1 构建验证

- 执行 web 前端构建。

### 10.2 测试验证

- 执行 Learn 面板 focused test。
- 视情况执行 Cards 相关测试或全量 web test。

### 10.3 冒烟验证

- 部署到 3000 后打开 Cards 视图，验证 Learn 面板可显示。

### 10.4 监控观察点

- 浏览器 console error。
- Learn 面板文本是否溢出或布局异常。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限 Learn Markdown 渲染及测试。
- 需补充事项: 无。
