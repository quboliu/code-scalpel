# 01 需求分析

## 背景

Cards 视图已经有项目、层、包、文件、符号的分层探索能力，也有命令面板统一入口。用户确认可以继续新增“阅读轨迹 / Trail”增强功能，即使它不是 Understand Anything 原项目中可确认的原生功能。该功能服务于持续探索时的回访和阅读路径保留。

## 目标

- 在 Cards 侧栏增加阅读轨迹，记录用户最近查看的位置。
- 轨迹支持 layer / package / file / symbol。
- 点击轨迹项可以回到对应节点。
- 支持清空轨迹。
- 中英文文案完整。
- 不改后端，不改 graph 数据模型。

## 非目标

- 不持久化到数据库。
- 不做跨浏览器、跨 session 同步。
- 不声称这是 Understand Anything 原生功能。

## 用户故事

- 作为代码地图阅读者，我希望看到最近探索过的 package、file、symbol，以便快速回到上下文。
- 作为持续阅读者，我希望清空轨迹，开始新的阅读路径。

## 输入输出

- 输入：当前 active layer / active package / selected selection 变化、用户点击轨迹项、用户点击清空。
- 输出：侧栏“轨迹”tab、最近访问列表、回访动作。

## 影响范围

- Cards 主入口、侧栏、文案、CSS、新 hook 和新 panel。

## 风险

- Cards 点击 layer/package 时并不会产生 `selectedSelection`，只会进入 active layer/package；轨迹必须监听当前位置而不是只监听选中节点。
- 如果直接保存完整 selection，会保留大量对象引用；本轮只保存轻量快照。
- 如果反复进入同一节点，轨迹可能重复；本轮按 nodeId 去重并把最新访问移动到顶部。

## 验收

- 点击 layer/package/file 后，侧栏“轨迹”tab 显示最近访问。
- 点击轨迹项能重新定位对应节点并回到 Info tab。
- 清空按钮能清空轨迹。
- 3000 部署后真实浏览器无 console error，`view=map` 不受影响。
