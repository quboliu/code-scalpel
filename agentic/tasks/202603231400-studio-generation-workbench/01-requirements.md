# 需求分析：Studio 工作台生成工作流优化

## 需求背景

当前 Studio 工作台页面（`/codesets/[id]/studio`）仅实现了**模板编辑器**功能：左侧绑定模板列表 + 画廊，右侧手动编辑模板源码和预览图表渲染。

后端已经具备完整的生成能力链路（`generation.create` → `artifacts` → `report`），但前端 Studio 首页**没有暴露生成入口**，用户无法：
- 输入 prompt 描述生成目标
- 选择文档/架构图模式并触发生成
- 查看运行历史和产出物

## 目标

将 Studio 工作台重构为 **AI 驱动的文档/架构图生成工作台**，核心流程为：

1. 选择模板（文档模板或架构图模板）
2. 输入 prompt（生成目标 + 范围说明）
3. 配置参数（模式、输出语言等）
4. 提交生成运行
5. 查看运行状态、历史运行、产出物列表
6. 快速跳转到运行详情和产出物详情

## 非目标

- 不修改后端 API（已具备所有需要的接口）
- 不修改 runs/[runId] 和 artifacts/[artifactId] 子页面（已完善）
- 不修改模板管理（doc-templates / graph-templates 页面）
- 不新增数据模型或接口

## 输入输出

### 输入
- 用户选择的模板 ID + 版本 ID
- 用户输入的生成目标（prompt）
- 用户输入的范围说明（可选）
- 模式选择（document / diagram）
- 输出语言（zh / en）

### 输出
- 调用 `api.generation.create()` 创建生成运行
- 页面展示运行历史列表 + 产出物列表
- 运行状态实时显示

## 影响范围

仅修改前端文件：
- `web/app/src/app/(dashboard)/codesets/[id]/studio/page.tsx`（主要重构）
- `web/app/src/lib/i18n.tsx`（新增少量翻译 key）

## 约束条件

- 必须使用已有的 `api.generation`、`api.artifacts`、`api.templates`、`api.workspace` API
- 保持与现有 runs/artifacts 子页面的导航一致性
- 保持中英文双语支持

## 风险点

- 模板列表同时包含 document 和 diagram 两种 kind，需要根据用户选择的 mode 过滤
- `generation.create` 需要 `template_version_id`，需要在选择模板时加载版本信息

## 验收标准

1. Studio 首页包含模板选择、prompt 输入、参数配置、提交生成的完整表单
2. 提交后能看到运行历史列表，支持查看状态、跳转详情
3. 产出物列表可见，支持跳转到产出物详情
4. 模板选择时展示预览
5. 表单验证完整，未填必填项时按钮禁用
6. 中英文翻译完整
