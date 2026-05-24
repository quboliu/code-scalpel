# 部署与验证

## 文档信息

- Task ID: 202603231500-frontend-module-restructure
- 日期: 2026-03-23

## 构建检查

- `npx next build` ✅ 通过，无编译错误

## 验证项

### 1. "Agent卡组"命名一致性 ✅

- `layout.tsx`: `layout.agent` → 'Agent Cards' / 'Agent卡组'
- `i18n.tsx`: 中英文均已统一，未发现残留的"智能分析"命名

### 2. Q&A 执行链路增强 ✅

- `ExecutionChain` 组件已重构，支持：
  - 每步显示通道图标和颜色（向量=绿色，图谱=紫色，Cypher=橙色，LLM=琥珀色，重排=青色）
  - 命中数量 Badge 展示
  - 置信度百分比
  - 可展开的详细描述
  - 总耗时统计
- 新增重排步骤展示（当多路召回时自动显示）

### 3. Pin-to-Agent 功能 ✅

- 点击"固定到Agent卡组"按钮：
  - 自动提取对应的用户问题
  - 保存问题、回答摘要、执行链路、来源数量、时间戳到 localStorage
  - toast 提示成功并提供跳转链接
- Agent 卡组页面：
  - 新增"已固定的问答链路"区域
  - 卡片显示：问题、回答摘要、链路步骤 Badge、时间戳、来源数
  - 支持移除操作（hover 显示删除按钮）
  - 支持"在问答中重新提问"跳转

### 4. Q&A 无 Cypher 控制台 ✅

- 确认 Q&A 模块中无独立 Cypher 查询控制台
- Cypher 仅作为执行链路中的一步展示（后端 RAG 管线自然产出）

### 5. 图谱子模块结构 ✅

- GraphModuleNav 已包含：可视化、浏览、目录、Text2Cypher、洞察
- layout.tsx 中 graphSubRoutes 已正确配置

### 6. 代码分析归属 Agent卡组 ✅

- analysis 作为 agent 子路由
- Agent 页面通过代码分析卡组链接到 analysis 页面

### 7. 多语言翻译 ✅

- 新增翻译 key：agent.pinnedChains / agent.pinnedChainsDesc
- 中英文均已添加

## 未覆盖的验证项

- 端到端交互验证（需要运行完整环境）
- 后端 API 返回数据格式适配验证（依赖后端运行）
