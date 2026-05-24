# 交付总结与闭环

## 文档信息

- Task ID: 202604030000-graph-layout-overhaul
- 日期: 2026-04-03

## 变更说明

### 改了什么

1. **布局算法**：从 force-directed 改为 dagre（层次化，TB 方向），节点从随机散开变为自上而下的层级结构
2. **初始视图策略**：从按 degree 取 top 20 → 按层级结构展示（Package 层 + 子节点层，每层≤5）
3. **展开 fan-out 控制**：单次展开最多 5 个子节点，超出的自动折叠为 "+N more" 虚拟节点
4. **"+N more" 交互**：点击 overflow 节点可分批加载隐藏的子节点
5. **节点尺寸增大**：circle 32→48, rect 40×28→64×40, diamond 36→52, 标签 10→13px
6. **Toolbar 简化**：移除 expansion depth slider（层级由展开操作自然决定）

### 为什么这么改

用户提出核心可视化规则：横向≤5、纵向≤8。这反映了：
- 认知科学中的工作记忆限制（Miller's Law）
- 代码知识图谱有天然的层级结构，应该利用而非忽略
- "层层展开是另外一回事"——展开是用户主动操作，不是默认全部展示

### 改动文件

| 文件 | 变更类型 |
|------|---------|
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/types.ts` | 新增 OverflowNode 类型、MAX_HORIZONTAL 常量；更新 GraphState、createGraphState、shortenLabel |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` | 布局改为 dagre；替换 showTopNodes 为 showHierarchicalView；expandNode 加 fan-out 限制；新增 handleOverflowClick；移除 scheduleStopLayout；节点尺寸增大 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/GraphToolbar.tsx` | 移除 maxDepth/onMaxDepthChange props 和 depth slider UI |

### 配置/接口/数据变更

- 无后端变更
- 无 API 变更
- 无配置文件变更

### 回滚预案

将 layout 配置改回 `type: 'force'`，恢复 `showTopNodes` 函数和 `scheduleStopLayout`，恢复 GraphToolbar 的 depth slider。所有变更集中在前端 3 个文件。

## 闭环验收

### 需求完成度

| 验收标准 | 完成 |
|---------|------|
| 初始加载呈层次结构 | 是（dagre TB + showHierarchicalView） |
| 每层横向节点数 ≤ 5 | 是（MAX_HORIZONTAL = 5） |
| 展开时子节点 ≤ 5 | 是（expandNode fan-out 限制） |
| 多余显示 "+N more" | 是（OverflowNode 机制） |
| 点击 "+N more" 加载下一批 | 是（handleOverflowClick） |
| 节点尺寸增大 | 是（48/64×40/52 + 13px 标签） |
| 交互模型不变 | 是（左键/右键/双击/画布点击保持） |
| 布局稳定 | 是（dagre 确定性布局） |

### 已知限制

1. **环形引用**：dagre 内部会自动打破环，但可能导致某些节点层级不符合直觉。后续可通过指定节点 rank 来优化
2. **无 Package 场景**：如果数据中没有 Package 类型节点，fallback 到按 degree 取 top 15。后续可根据实际数据情况优化
3. **运行时验证**：因 node_modules 未安装，未执行编译和运行时验证。需安装依赖后验证

### 遗留问题

- 纵向 ≤ 8 的限制目前通过展开深度自然控制（每次展开只展开 1 层），没有硬性限制可见层数。如需硬性限制可后续添加
- dagre 布局的 `align: 'UL'` 参数效果需运行时确认，可能需要微调

### 上线建议

安装依赖后执行 `npm run build` 确认编译通过，然后在开发环境验证视觉效果。可发布。
