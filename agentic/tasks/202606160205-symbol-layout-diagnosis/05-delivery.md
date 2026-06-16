# 符号布局偏移诊断交付

本次任务按用户要求只做只读诊断，未修改业务代码。结论是：当前实现并没有真正按“可视不规则文件色块的中心向外均匀扩散”来布局符号；算法先用 `buildingRects[file]` 的内缩矩形作为符号布局空间，再用文件 province 做裁剪。对于 `api/project/handler.go` 这类文件，可视 province 会比原始 building rect 大很多并向上/向右扩张，但符号仍被限制在原始 rect 附近，所以在截图中集中到色块偏左下方。独立子代理诊断也确认：degree 只影响排序，高连接符号靠当前算法选出的中心，但这个中心不是可视色块的真实视觉中心，候选点也不是在整个 province 内均匀撒点。

补充评审：尝试通过本机 Claude CLI 做只读评审，但两次均超时且无输出，因此未作为有效评审意见采纳；随后使用子代理按同一份上下文做独立设计评审。评审结论为“部分赞同”：根因判断成立，但原方案还必须进一步收口，尤其不能只改 symbol layout。真正一步到位的边界应是引入强制性的 `FileRegion` 几何事实源，替换 `buildRooms`、`buildRouteCtx`、`buildRoadNetwork` 的旧 `buildingRects` 依赖；`buildingRects` 只允许作为 territory seed 和无 province 兜底。评审还指出 `symbolSeedRect`、文件级 backbone gate、intra file router 都仍带矩形世界观，如果不一起改，后续仍会出现符号、道路、焦点线彼此错位的问题。
