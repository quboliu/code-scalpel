# 设计方案

## 候选方案

### 方案 A：在 ProjectOverview 内局部复制复杂度算法

优点：改动少。

缺点：会让复杂度筛选器和概览面板出现两套算法，后续阈值调整容易不一致。

### 方案 B：导出并复用 Cards 复杂度算法

优点：复杂度语义统一；Project Overview、筛选器与未来详情面板可以共用同一判断。

缺点：需要轻微调整 `cardsVisibleGraph.ts` 的导出接口。

### 方案 C：引入后端项目元数据

优点：可完整补齐 UA 的 languages、frameworks、analyzedAt。

缺点：涉及接口和数据库，超出本次垂直切片。

## 最终方案

采用方案 B。本次只补齐前端可真实推导的洞察：

- 导出 `cardsComplexityForNode`，`isNodeAllowedByFilters` 改为调用该函数。
- Project Overview 遍历 `model.nodeToSelection` 统计 simple / moderate / complex。
- 从 `model.files` 的文件名扩展名推导语言 chips，显示出现频率最高的若干项。
- 按文件扩展名 / 路径推导 code、config、docs、infra、data、domain 类别 breakdown。
- 新增中英文 locale 文案。
- 添加轻量 CSS，让新增区块贴近 UA 原生小标题、chips、三列复杂度卡片的风格。

## 不展示的内容

- `frameworks`：当前没有可靠模型字段，不展示。
- `analyzedAt`：当前没有可靠模型字段，不展示。

## 验证方案

- `pnpm --filter @code-scalpel/web lint`
- `pnpm --filter @code-scalpel/web typecheck`
- 构建 / 部署到 3000。
- 用 Puppeteer 打开 `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。
- 验证 Project Overview 内出现复杂度分布与语言 / 文件类型洞察，console error 为 0。
