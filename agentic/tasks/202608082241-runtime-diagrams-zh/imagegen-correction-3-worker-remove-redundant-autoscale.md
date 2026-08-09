# Image Gen Correction：删除蓝色说明中的冗余 Autoscale

In the blue explanatory note at the far upper-right of the workerLoop goroutine pool, replace the whole note with exactly:

`仅控制 workerLoop goroutine 数量，`

`不改变容器数量。`

The separate black card title `autoscale loop` must remain exactly unchanged. Preserve every other element and word.
