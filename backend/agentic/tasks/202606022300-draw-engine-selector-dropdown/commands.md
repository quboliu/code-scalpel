# commands

task: 202606022300-draw-engine-selector-dropdown

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Read PixPin_2026-06-03_10-58-58 | 看引擎排丑问题 | 确认一排 pill 占空间 |
| 2 | 改 EngineSelector.tsx | 重写为分组下拉 | done |
| 3 | 改 i18n.tsx | engine 分组文案 | done |
| 4 | 改 CanvasArea.tsx | 去左组 overflow-x-auto（裁剪下拉） | done |
| 5 | build+up frontend ×2 | 含裁剪修复重建 | exit 0 |
| 6 | verify_engine_dropdown.cjs | 下拉/分组/切换/截图 | 全绿 0 error |
