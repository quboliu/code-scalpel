# 05 交付总结 —— GitHub 上「仿 Hugging Face 前端」项目调研

## 任务

用户要求在 GitHub 全局搜索仿 Hugging Face 的前端项目（练手 clone / 正经独立开源皆可），
用作 Code Scalpel 首页「HF 级审美」精修的参照。属纯调研，豁免全流程，仅落盘本摘要。

## 方法

`gh search repos` 多关键词（huggingface clone / frontend / hub clone …）+ `gh repo view` 取详情
+ WebSearch 两轮（HF clone Next.js / 自托管 HF 替代）补盲。`gh` 仓库搜索对此类需求召回弱，
WebSearch + topic 扫描才捞到正经项目。

## 结论：分档清单

### A. 最贴我们技术栈（Next.js + Tailwind，可直接借鉴组件/布局）
- **esmadrider/hugging-face-clone** ★12 · Next.js + TS + Tailwind + Storybook/Playwright/Jest ·
  live demo `hugging-face-clone.vercel.app` · 早期但工程规范好的 HF Hub 全栈 clone，练手/借鉴首选
  （与我们栈一致，组件可移植）。

### B. 正经独立的 HF 替代平台（完整 hub 前端，看布局/卡片/导航如何复刻 HF）
- **OpenCSGs/csghub** ★4180 · Vue · OpenCSG 出品的开源 LLM/模型/数据集管理平台，HF-Hub 对标，
  最重量级独立项目。
- **KohakuBlueleaf/KohakuHub** ★204 · Python 后端 + Vue 3 前端 · 自托管 HF 替代，活跃（2026-06 更新），
  文件浏览/编辑/commit 历史/组织 RBAC/配额。

### C. HF 官方开源前端（最权威参照；其主站 moon-landing 未开源）
- **huggingface/chat-ui** ★10771 · SvelteKit/TS · HuggingChat 真身，研究 HF 真实组件与设计语言的最佳样本。

### D. 周边（非 UI clone）
- **vtuber-plan/olah** ★244 · Python · 自托管 HF 镜像服务（文件级），非前端。

## 建议

参照优先级：① esmadrider/hugging-face-clone（同栈、可直接抄布局/Tailwind 类）→ ② csghub & chat-ui
（看完整 hub 与 HF 真实设计语言）。HF 官方主站前端闭源，故「最像 HF」的可读源码是 chat-ui + 第三方 clone。
