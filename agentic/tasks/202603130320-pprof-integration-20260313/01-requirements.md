# 需求分析：pprof 性能热点集成

## 需求背景
项目当前为纯静态分析平台，无法回答"哪些函数最消耗 CPU""内存分配热点在哪里"等性能问题。pprof 是 Go 生态标准的性能采样格式，集成后可将动态性能数据叠加到静态代码图谱上。

## 目标
- 支持上传 pprof profile 文件（CPU、内存、goroutine 等）
- 解析 profile 提取函数级采样统计
- 将热点数据匹配到知识图谱中已有的 Function/Method 节点
- 前端提供热点排行表和图上热力着色

## 非目标
- 实时性能采集（不内嵌 pprof HTTP server）
- 火焰图渲染（可后续集成）
- 时间线视图（属于 Trace 集成范畴）

## 输入输出
- 输入：用户上传的 pprof protobuf 文件
- 输出：热点函数排行、图节点热力属性

## 影响范围
- 新增 `pkg/api/profile/` — profile API
- 新增数据库表 `profile_uploads` 存储 profile 元数据
- 新增前端 profile 页面
- 修改 graph 页面支持热力着色

## 约束条件
- 新增依赖：`github.com/google/pprof/profile`
- pprof 文件通常较小（< 10MB），可直接 multipart 上传

## 风险点
- 函数名匹配可能不完全（pprof 使用完整包路径+函数名，需与 IR 节点 ID 对齐）
- 大型 profile 可能包含数千个函数采样

## 验收标准
1. 可通过前端上传 pprof 文件
2. 上传后显示热点函数排行表
3. Graph 页面可开启热力模式，按采样数着色节点
4. 后端和前端编译通过
