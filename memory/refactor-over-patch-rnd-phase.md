---
name: refactor-over-patch-rnd-phase
description: R&D 迭代期偏好——原有实现落后就重构，别缝缝补补堆屎山；要最佳实践、高效优雅
metadata:
  type: feedback
---

用户明确：当前处于**研发迭代期**。实现新功能时，若**原有实现落后/不合理，应直接重构**，而不是在其上缝缝补补、屎山堆屎。要采用**最佳实践**，代码**高效优雅**。

**Why:** 研发期重构成本低、收益高；累积 bolt-on 补丁会让核心逻辑（如 ProfileHandler.Handle 这种已叠加切片1/2 的 god-method）退化成技术债屎山，后续迭代越来越难。

**How to apply:** 动手实现前先评估既有实现是否合理——不合理就重构它（不只是再加一层 if/分支/注入）。优先 best practice、清晰职责拆分、可测试、高效优雅，而非"最小 diff"。重构仍守工程纪律（先分析设计、改不丢功能、对等才 cutover、症状级验证）。与 [[profile-cards-zread-codewiki-direction]] 主线一致。
