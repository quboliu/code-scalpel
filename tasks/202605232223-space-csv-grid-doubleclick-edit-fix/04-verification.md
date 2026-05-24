# 部署与验证

## 验证环境
- 路径：`web/app`
- 时间：2026-05-23
- 说明：本次为前端交互修复，无独立部署步骤，执行编译与测试验证。

## 构建/编译检查
- 命令：`npx tsc --noEmit`
- 结果：✅ 通过

## 单元/集成测试
- 命令：`npx vitest run src/__tests__/space/`
- 结果：✅ 通过（`4` 个文件，`25` 个测试全部通过）

## 症状级验证（双击问题）
- 证据采集命令（修复前）：`npx vitest run src/__tests__/space/csv-grid-interaction.test.tsx`
- 观测到的事件顺序（修复前日志）：
  - `td:mousedown`
  - `td:click`
  - `td:mousedown`
  - `td:click`
  - `td:dblclick`
- 同时在组件临时诊断日志中观测到：`CsvGrid:onMouseDown` 仅首个 `mousedown` 触发，后续双击链路未再进入 cell React 处理器。
- 修复后回归：`csv-grid-interaction.test.tsx` 中“双击未聚焦单元格进入编辑”通过。

## 其他关键行为回归
- 单击再单击进入编辑：✅ 通过
- `F2` / `Enter` 进入编辑：✅ 通过
- `readOnly` 守门：✅ 通过

## 风险与替代验证
- 本次未做真人浏览器手工点击录屏，主要依赖 `vitest/jsdom` 事件回归。
- 风险可控原因：修复面集中在 cell 鼠标入口，键盘与提交逻辑未改动，且已有针对性回归测试覆盖。
