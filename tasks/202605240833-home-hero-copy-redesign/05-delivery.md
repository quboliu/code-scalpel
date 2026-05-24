# 05 - 交付总结与闭环

- Task ID：202605240833-home-hero-copy-redesign
- 日期：2026-05-24
- 任务级别：A 级（i18n 文案重写，零后端）
- 结论：用户选定方案 B（极简动作派，Vercel 风），已落地中英 5 key；自动验证全过；浏览器实测待用户验。

## 一、变更说明

### 改了什么

`web/app/src/lib/i18n.tsx` 中改 5 个 `home.*` key（中英各一份）：

- `home.kicker`
- `home.heroTitle`
- `home.description`
- `home.modulesTitle`
- `home.modulesDesc`

### 为什么这么改

用户原话：

> 当前的"Code Scalpel 把包、文件、函数与调用路径映射到同一份工作模型里…"以及"看清一个代码库真正如何运转。"的这些文本，太蠢了。

诊断：

- heroTitle 用「看清」「真正」等无聊动词与 filler word，差异化为零
- description 70+ 字一句长从句，列举 4 个技术名词卖"我们做了什么"，不卖价值
- 「工作模型 / 可行动的知识」是英文 marketing 黑话的生硬直译
- 同等问题也在 modulesTitle / modulesDesc

### 三方设计过程

| 方 | 推荐 |
|---|---|
| claude | 痛点共鸣派（"通灵"） |
| codex gpt-5.5 | 直白收益派（"先看影响"） |
| agy | 反问派（"改这行会影响哪里"） |

合并去重为 4 个最强候选呈用户决断。用户选了第 5 个方向 —— **B 极简动作派（Vercel 风）**，因为它最有"品牌印记"（三动词节奏感强）。

### 改动文件总计

1 个文件（`i18n.tsx`）；0 后端；0 排版骨架变更；0 新依赖。

### 配置 / 接口 / 数据变更

无。

## 二、闭环验收

| AC | 项 | 结果 |
|---|---|---|
| AC1 | heroTitle 改后更短 / 更有力 / 不抽象 | ✅ 11 字（中）/ 3 词（英），三动词节奏 |
| AC2 | description 改后两短句、去行话 | ✅ 47 字（中）/ 27 词（英） |
| AC3 | 颜色 / 背景风格未变 | ✅ |
| AC4 | 中英风格一致 | ✅ 都是「动作 · 价值」结构 |
| AC5 | tsc / vitest / docker rebuild / `/` 200 全过 | ✅ |
| AC6 | 文案 SSR 生效（curl 验证） | ✅ 抓到 `Upload. Understand. Evolve` + `semantic workbench` |
| AC7 | 用户浏览器实测 | ⏳ |

### 验证证据

- `npx tsc --noEmit` exit 0（services-i18n.test 历史 type debt 与本任务无关）
- `npx vitest run` 14 文件 / 100 case
- `docker compose up -d --build frontend` Started
- `curl http://192.168.67.3:3000/` 200
- `curl / | grep 'Upload. Understand. Evolve'` ✅

## 三、上线建议

✅ 可发布。零风险（仅文案 / SSR 立即生效）。

## 四、后续待办（v2 备选）

| 项 | 说明 |
|---|---|
| 4 张模块卡 desc | 本任务未改（"上传仓库、运行多语言 Worker，并管理图谱生成任务"等仍偏堆名词）；若用户感觉"还蠢"可另开 task |
| Flow 区 3 行 | "多语言 Worker 将源码压缩包转成统一 IR"等行话偏多；同上 |
| hero h1 字号 / 字距 | 三动词新文案可能希望加大 `text-6xl` 或加大 `tracking-wide`，用户可考虑视觉调整 |
