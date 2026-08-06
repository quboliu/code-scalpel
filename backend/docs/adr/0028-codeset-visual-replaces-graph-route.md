# ADR 0028：Codeset Visual 取代独立 Graph 路由

2026-06-28 的 codeset 模块重构决定用 `/codesets/[id]` 作为唯一用户-facing 的 codeset 详情壳，Profile / Code / Visual / Space 都在这个壳内切换；Visual 内部再切 `graph` / `map` / `cards`。这取代 ADR 0027 的 `/codesets/[id]/graph?view=map|cards` 方案：旧 graph child route 不保留兼容入口，避免和右上角主视图切换条形成两个并行导航真源。

后果：前端分享、导航、代码跳转和 QA 上下文都应指向 `/codesets/[id]?tab=visual&visual=graph|map|cards`；后端 graph API 仍是事实源，但不定义用户路由。Graph / Map / Cards 仍必须共享同一分析版本、语义世界坐标、实体索引、RelationshipPath 和解释事实，只改变 Visual view 的表现方式。
