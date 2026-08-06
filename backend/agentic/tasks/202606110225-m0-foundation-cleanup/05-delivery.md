# 交付总结：M0 地基清尾

**状态：已闭环**

## 变更说明（6 切片，main `54c36e48..76073ceb`，净 -910 行）

| 切片 | commit | 内容 |
| --- | --- | --- |
| S2 | `47c5c3c7` | drawchat 陈旧 strangler 注释按现状改写（取证证实旧单发路径早已删除） |
| S4 | `b1a99aaa` | visibility 词表清尾：修 `IN (Public, Public)` 重复字面量真 bug、注释与测试 DDL 对齐二元词表 |
| S1 | `2e728c39` | planner 旧路径退场：删 planner.go / runPlannerBased 及专属类型；Register 硬性要求 tool_use；router.go 七处吞错误注册改为响亮报错 |
| S3 | `48f678bc` | Unified QA 常开：删 UNIFIED_QA_ENABLED 开关与旧 SSE 编排分支；对等取证无缺口（旧路径 double-done/double-delta 属 bug 不保留） |
| S7 | `653be131` | space-backfill 退役：live 数据 39 行实证清零后删除 worker 模式与 pkg/spacebackfill 整包 |
| S5 | `76073ceb` | advisor → cody 全面更名：后端整包/路由/Engine/DTO 适配层删除 + 前端 store/组件/API 路径一次切净 |

## 验证结论

构建/单测/类型检查全绿；主栈部署后 live 冒烟通过（含 Cody SSE 实流、新旧路由切换、puppeteer 前端门禁 console error 0）。详见 04-verification.md。

## 实施过程要点

- 三波派发（sonnet subagent 干实施，主会话设计/审查/验证）；S5 第一次派发死于 API 连接中断，取证现场干净后重派成功。
- 立项取证推翻勘察两条结论（S2 已收口、S6 模板双目录系配对设计），概设处置表已随证据更正——再次验证「probe 高估、运行级证据为准」。

## 遗留与 follow-up

1. Cody 系统提示词文案仍自称「高级顾问助手」——prompt 文案打磨，非命名漂移（小）。
2. graph 包内 `askQuestionCypherOnly*` 系列保留：被 unified 启动失败 fallback 与非 SSE `AskQuestion` 路径使用；非 SSE QA 路径的收口另行评估（中）。
3. 语言 runtime worker 镜像（java/rust/c/cpp/python/ts）未重建——本次改动对其唯一影响是删除了从未在这些容器使用的 backfill 模式，行为无变化；下次任一镜像重建时自然带上。
4. decompiler 镜像因 Docker Hub 网络 EOF 未重建（无改动，不影响）。

## 闭环结论

M0 退出判据全部达成：planner 不存在、全 surface 走统一循环、visibility 词表零残留、advisor 命名清净、backfill 退役。v2 里程碑 M0 关闭，下一步按概设进入 M1（统一资产内核，先出独立 ADR）。
