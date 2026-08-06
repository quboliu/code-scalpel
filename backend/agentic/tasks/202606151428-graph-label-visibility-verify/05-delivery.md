# 05 交付总结

## 需求分析摘要

用户要求确认文件 label 的缩放行为：远处或低细节层级不显示可以接受，但一旦文件 label 已经出现，继续放大、靠近时就不应该再次消失。

## 现状分析摘要

当前 `/codesets/[id]/graph` 的 MapLibre 实现使用 `building-label` symbol layer 绘制文件名小色块。该 layer 在 `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts` 中配置了 `minzoom: zLabel` 和 `maxzoom: zSym + 1.5`，并且通过 `minLabelZoom` filter 控制文件名是否达到可读阈值。

实测 dogfood 项目 `971fb8c1-fad7-4a8a-b181-33132db7f064`：

- `building-label` layer 配置为 `minzoom: 8`、`maxzoom: 9.5`
- 文件 label `c.go` 在 zoom `8.8` 时可见，渲染查询返回 `1`
- 同一个视点拉近到 zoom `10.5` 后，`building-label` 渲染查询返回 `0`

因此，用户描述的行为属实：文件 label 出现后，继续放大会因为 layer 的 `maxzoom` 而消失。

## 设计方案摘要

本次任务只做验证，不实施修改。后续修改方向应当让文件 label 在达到首次显示条件后持续显示，至少不能再被 `building-label.maxzoom` 截断。若担心与 symbol 名称重叠，需要另行用更精细的 collision、priority 或 zoom 级样式策略处理，而不是让 label 在近距离直接消失。

## 实施内容

未改业务代码。新增本任务的交付记录和命令记录。

## 验证结果

已用真实前端页面 `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph` 做 Puppeteer 冒烟验证，并截图检查：

- `/tmp/graph-label-visible-mid.png`：zoom `8.8` 时可见文件 label
- `/tmp/graph-label-hidden-high.png`：zoom `10.5` 时同一 label 不再显示

验证结论：当前行为与用户反馈一致，问题成立。

## 交付总结与闭环结论

本次闭环为“需求理解 + 现有行为验证”。结论是：第三个需求成立，当前实现确实会让已经出现的文件 label 在继续放大时再次消失，直接触发点是 `building-label` layer 的 `maxzoom` 限制。
