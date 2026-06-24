# 04 验证记录

## 文档信息

- Task ID: 202606232255-image-assets-zh-localization
- 需求标题: 面试专区图片资产中文版生成
- 日期: 2026-06-24
- 负责人: Codex

## 1. 验证范围

- `docs/面试专区/assets/` 下原有 33 张 PNG 图片。
- 本次新增的 33 张 `*-zh.png` 中文版图片。
- 本次任务过程文档与命令记录。

## 2. 执行结果

| 验证项 | 命令 / 工具 | 结果 |
| --- | --- | --- |
| 源图数量 | `find docs/面试专区/assets -name '*.png' ! -name '*-zh.png' \| wc -l` | 通过，33 张 |
| 中文版数量 | `find docs/面试专区/assets -name '*-zh.png' \| wc -l` | 通过，33 张 |
| 命名对应 | `comm -3 <(源图映射 *-zh.png) <(实际 *-zh.png)` | 通过，无缺失 |
| 视觉抽检 | `view_image` 逐批查看代表性输出 | 通过，普通英文已中文化，专业术语大体保留英文 |
| 尺寸检查 | `magick identify` 比较原图与中文版 | 发现 12 张存在尺寸漂移 |

## 3. 已知差异

图片由 `image_gen` 做 raster text-localization，部分输出尺寸与原图不是像素级一致。已发现的尺寸差异包括：

- 多张横版图从 `1693x929` 变为 `1692x929`，属于 1px 级差异。
- `09-incremental-three-phase-zh.png`、`09-job-lifecycle-serial-write-zh.png`、`10-cas-blob-lifecycle-zh.png`、`12-sse-lifecycle-zh.png`、`13-worker-sandbox-boundaries-zh.png` 有小幅宽高漂移。
- `13-defense-in-depth-layers-zh.png` 从原始竖版 `1024x1536` 变为横版 `1536x1024`，属于明显布局差异。

用户在 2026-06-24 明确表示“就这样吧，我接受稍微有点不一样，这个任务结束了”，因此本轮不再继续修复这些视觉差异。

## 4. 验证结论

- 数量和命名闭环：通过。
- 原图保留：通过，未覆盖任何原始 PNG。
- 中文版资产产出：通过，33 张中文版均已落盘。
- 像素级一致性：未完全满足；差异已记录，并已获得用户接受。
