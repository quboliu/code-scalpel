# 现状分析

## 当前状态
- `package.json` 无测试相关依赖
- 无测试配置文件
- 无测试文件
- 仅有 `scripts/studio-browser-smoke.mjs` 冒烟脚本（非框架测试）

## 可测试模块
- `src/lib/api.ts` — resolveApiBase、ApiError 等纯函数
- `src/stores/useAuthStore.ts` — Zustand auth store
- `src/app/(dashboard)/codesets/[id]/graph/_lib/types.ts` — 纯工具函数（extractPackage, derivePackage, shortenLabel 等）
