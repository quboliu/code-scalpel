# 05 交付总结 — graph-explorer-fusion

## 变更说明
默认 /graph 视图由纯列表升级为三栏图探索器（G6 v5）：schema 面板+实体目录+全文搜索 / 探索画布 / Inspector。功能：社区总览冷启动、社区钻取、定向拓展（右键：方向×边类型）、补全一度边、路径查找（全路径+最短路+上图）、类型过滤（置灰/隐藏）、洞察叠加层（复杂度/热点/死代码/循环依赖）、共同邻居、异常探测（孤立点/Tarjan 环）、Cypher Console（CodeMirror+模板+历史+结果上图+429 提示）、快照（localStorage+JSON 导入导出）、URL 深链接（seed/seedq/depth/overlay）、导出 PNG/CSV、i18n（重写孤儿 graph 键块 33 键，chrome 全接 next-intl）。旧 GraphEntityView 删除（能力全收编，零功能损失）。

## 关键决策
探索器统一 elementId 命名空间（与后端六件套契约一致）；store 单向数据流驱动 G6；社区=文件级聚类（钻取自动一跳补符号）；快照走 localStorage 不动 DB。

## 遗留（如实记录，不阻塞）
notices/对话框内部文案暂为中文（chrome 已 i18n）；brush 多选未接 store 多选集（共同邻居经路径槽位实现）；`__tests__` 的 11 个既有类型错误属历史债（另立任务）。

## 闭环结论
已闭环：验证见 04；容器 :3000 已运行最终镜像；分支 feat/graph-explorer-fusion 合并 main 并推送。
