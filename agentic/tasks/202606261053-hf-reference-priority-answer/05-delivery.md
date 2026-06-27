# 05 交付总结 —— Hugging Face 参照项目优先级判断

本次任务是纯知识问答：回答既有 Hugging Face / HF-like 开源参照清单里哪个最值得参考。结论：若目标是实际改造 Code Scalpel 前端页面，首选 `esmadrider/hugging-face-clone`，因为它与本项目同为 Next.js + TypeScript + Tailwind，DOM 结构、Tailwind class、列表页和卡片布局的迁移成本最低。`huggingface/chat-ui` 更适合学习 HF 官方真实设计语言；`OpenCSGs/csghub` 更适合参考完整 HF-like 平台的信息架构、色板和设计 token；`KohakuHub` 更适合看 repo 详情和文件页模式。实际实施建议以 `hugging-face-clone` 为主参照，配合 `chat-ui` 校准官方质感，必要时用 `csghub` 补完整平台色板和 faceted 浏览细节。

