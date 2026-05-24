# 命令与工具记录

## 文档信息

- Task ID: 202605231128-project-glossary
- 日期: 2026-05-23

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `list_dir` (根目录) | 获取项目初始目录拓扑 | ✅ 成功 (发现 Go + Web 架构) |
| 2 | `view_file` (`README.md`) | 阅读平台定位、核心组件与三阶段流式时序 | ✅ 成功 |
| 3 | `list_dir` (`docs`) | 查看项目文档目录，寻找设计依据 | ✅ 成功 |
| 4 | `list_dir` (`internal`) | 查看内部核心包结构，定位模型与数据库 | ✅ 成功 |
| 5 | `list_dir` (`internal/models`) | 寻找并列出核心数据库实体 | ✅ 成功 |
| 6 | `list_dir` (`pkg`) | 获取业务模块核心包名 | ✅ 成功 |
| 7 | `view_file` (`docs/PROJECT_OVERVIEW.md` L1-800) | 学习全栈架构拓扑、技术选型决策及多语言 Worker 机制 | ✅ 成功 |
| 8 | `view_file` (`docs/PROJECT_OVERVIEW.md` L801-1277) | 学习 ReAct Agent 窗口控制、多 LLM 绑定与 RAG 检索管线 | ✅ 成功 |
| 9 | `view_file` (`go.mod`) | 分析第三方依赖与底层框架配置 | ✅ 成功 |
| 10 | `list_dir` (`deployments`) | 寻找容器编排文件 | ✅ 成功 |
| 11 | `view_file` (`deployments/docker-compose.yml` L1-300) | 分析 pgvector 扩展及安全沙箱 seccomp 设置 | ✅ 成功 |
| 12 | `view_file` (`deployments/docker-compose.yml` L301-479) | 探索 isolated render network 架构及 headless 容器零出网策略 | ✅ 成功 |
| 13 | `view_file` (`internal/models/diagram_set.go`) | 精确研判架构图集 (DiagramSet) 概念、标签空间与 style 风格指纹向量 | ✅ 成功 |
| 14 | `view_file` (`internal/models/agent_session.go`) | 精确研判 Agent 会话接力 (Session Relay) 及继链接续流 | ✅ 成功 |
| 15 | `view_file` (`internal/models/skill.go`) | 精确研判技能系统 (Skill System) 物理结构与策略/自由模式解耦 | ✅ 成功 |
| 16 | `view_file` (`internal/models/generation_run.go`) | 分析代码生成运行与 D3 架构文档关联 | ✅ 成功 |
| 17 | `view_file` (`pkg/api/router.go` L1-800) | 分析 API 路由、RAG 向量检索融合及缩略图预渲染 runner 触发 | ✅ 成功 |
| 18 | `view_file` (`pkg/api/router.go` L801-1024) | 探究画像卡片主动触发、全局 Advisor 记忆与 proxy plantuml 集成 | ✅ 成功 |
