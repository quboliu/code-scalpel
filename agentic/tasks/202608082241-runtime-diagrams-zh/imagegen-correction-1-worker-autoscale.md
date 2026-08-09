# Image Gen Correction：修正 Autoscale 拼写

Use case: text-localization
Input image: the generated Chinese Analysis Worker diagram is the edit target.

Change exactly one thing: in the blue explanatory note at the upper-right of the workerLoop goroutine pool, replace the misspelled first word with the exact professional term `Autoscale`.

The complete note must read exactly:

`Autoscale 只控制 workerLoop goroutine 数量，不改变容器数量。`

Preserve everything else pixel-for-pixel as closely as possible: all other text, Chinese localization, title, formulas, numbers, boxes, icons, arrows, lines, colors, positions, lane count, branches, storage nodes, and canvas size. Do not change any other word. No extra text or watermark.
