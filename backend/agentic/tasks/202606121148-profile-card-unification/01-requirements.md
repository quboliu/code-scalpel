# 01 需求分析：Profile Card 与文轨合一（README 概念退役）

## 背景
平台同时存在两条"项目理解"产物线：① Profile Card（老功能，独立 agent 会话生成，概览页有视图和重新生成按钮，幻觉高、无确定性证据）；② M2 四产物流水线的 readme 文轨（两段式证据管线，质量高，但无展示位、无手动触发）。定位重复、双轨混乱。另：README 命名与项目作者自带的 README 撞车，属命名错误。

## 目标
一条管线、一份文档、一个展示位、一个按钮：
1. 轨道更名 readme → profile（DB 枚举、job_type、文件名、代码标识、文案全链路改，不留旧名兼容垫片；数据全 seed 可直接迁移）
2. Profile Card 内容本体 = profile 轨产出的项目画像 Markdown；概览页 Profile 视图渲染它
3. profilecard 旧 agent 生成链路整体退役；旧结构化字段勘察后并入证据包，功能零丢失
4. 概览页「重新生成」按钮接 RerunTrack(profile)；顺势暴露四轨手动重跑 API + 产物状态条每轨重跑按钮
5. 语义定位：作者 README=自述，Profile Card=源码事实解剖的体检报告，并存不冲突

## 非目标
不动其他三轨语义；不碰 M3/M6/M8；不改双形态登记机制本身。

## 验收（症状级）
概览页点「重新生成」→ 新管线重跑 → 视图内容更新且产物 meta 带 evidence/paradigm；旧链路删除后前后截图对照功能零丢失；全量 build+test 过。
