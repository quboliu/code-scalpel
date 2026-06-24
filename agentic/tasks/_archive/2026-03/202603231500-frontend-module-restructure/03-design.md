# 方案设计

## 文档信息

- Task ID: 202603231500-frontend-module-restructure
- 日期: 2026-03-23

## 候选方案对比

### 方案 A: 最小改动方案

仅增强 Q&A 执行链路展示和实现 Pin-to-Agent 功能。其余结构已正确，不做调整。

**优点**: 改动范围小，风险低
**缺点**: 无

### 方案 B: 全面重构方案

重新设计路由结构、导航层级，大规模改动。

**优点**: 从零开始设计最优结构
**缺点**: 改动范围大、风险高、当前结构已基本正确无需重建

## 最终方案：方案 A（最小改动）

根据现状分析，当前结构已大体正确，主要缺口在 Q&A 模块的功能增强。

## 变更点清单

### 变更 1: Q&A 执行链路增强

**文件**: `web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx`

**改动**:
- 增强 `ExecutionChain` 组件，展示更详细的执行信息：
  - 每个通道的命中数量和置信度
  - 检索结果的来源摘要
  - 重排前后的顺序变化（如有）
  - 各步骤耗时
- 每个步骤可展开查看详情
- 用不同颜色/图标区分各检索通道（文档检索、向量检索、图谱检索）

### 变更 2: 实现 Pin-to-Agent 功能

**文件**: `web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx`

**改动**:
- 实现 `handlePinToAgent` 函数
- 点击"固定到Agent卡组"后弹出确认对话框，显示链路摘要
- 调用后端 API 保存为 Agent 卡组（如无后端 API，先用 localStorage 存储）
- 保存成功后 toast 提示并可跳转到 Agent卡组页面

**文件**: `web/app/src/app/(dashboard)/codesets/[id]/agent/page.tsx`

**改动**:
- 新增"已固定的链路卡组"区域，显示从 Q&A 固定过来的链路
- 每个固定卡组显示：问题摘要、执行链路、时间戳
- 支持删除已固定的卡组
- 支持点击重新执行该链路

### 变更 3: i18n 补充

**文件**: `web/app/src/lib/i18n.tsx`

**改动**: 补充 Pin-to-Agent 相关的翻译 key

## 接口变更

无后端 API 变更。Pin-to-Agent 暂用 localStorage 实现前端持久化。

## 兼容性影响

无。所有变更为前端增量改动，不影响已有功能。

## 回滚方案

Git revert 即可。

## 验证方案

1. 构建检查: `npm run build` 通过
2. Q&A 模块: 验证执行链路展示增强效果
3. Pin-to-Agent: 验证固定、展示、删除流程
4. Agent卡组: 验证已固定卡组的展示
5. 多语言: 验证中英文翻译完整
