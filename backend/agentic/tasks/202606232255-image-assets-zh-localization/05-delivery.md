# 05 交付总结

本轮已为 `docs/面试专区/assets/` 下 33 张 PNG 图片新增对应中文版，命名统一为 `*-zh.png`。处理方式为使用 Codex `imagegen` skill 的内置 `image_gen` text-localization 流程：普通英文翻译为中文，API、MCP、IR、RAG、SSE、CAS、ADR、STAR、Neo4j、PostgreSQL、Worker、LLM、函数名、路径、字段名等专业术语尽量保留英文。原始英文图片未覆盖，现有 Markdown 引用也未改动。

验证已确认源图 33 张、中文版 33 张，命名一一对应。已知部分图片与原图存在尺寸或布局漂移，尤其 `13-defense-in-depth-layers-zh.png` 被生成模型重排为横版；用户已明确接受“稍微有点不一样”并要求结束任务，因此本轮按已产出的中文版资产闭环交付。后续若需要像素级严格一致，建议改用可审计的 SVG/Canvas 源图重绘或手工排版，不再依赖 raster 文字生成模型。
