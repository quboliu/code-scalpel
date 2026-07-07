// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: graph
import type { components } from '@/lib/api-types.gen';

// TODO(codegen): gen 对应 GraphNode 的 layout_x/layout_y/community_id/layout_version 均为必填
// （非 optional，仅 x/y 允许 null）。前端在
// src/app/(dashboard)/codesets/[id]/graph/explorer/ExplorerView.tsx 的
// seedNodeFromSearch / seedNodeFromCatalog 会现场构造只有 {id,type,name,properties} 的种子节点，
// 依赖这 4 个字段可选；直接别名会让这些字面量编译失败，保留手写（更宽松，向下兼容 gen 返回值）。
export interface GraphNode {
    id: string;
    type: string;
    name: string;
    properties?: Record<string, unknown>;
    layout_x?: number | null;
    layout_y?: number | null;
    community_id?: string;
    layout_version?: string;
}

export type GraphEdge = components['schemas']['GraphEdge'];

export type GraphData = components['schemas']['GraphResponse'];

export type LayoutCommunity = components['schemas']['LayoutCommunity'];

export type LayoutCommunityEdge = components['schemas']['LayoutCommunityEdge'];

export type GraphLayoutCommunities = components['schemas']['LayoutCommunitiesResponse'];

export type GraphLayoutRebuildResponse = components['schemas']['LayoutRebuildResponse'];

// --- Graph Explorer（六件套，后端 task 202607041311-graph-explorer-api）---
// 探索器一律使用 elementId 命名空间（catalog / search / subgraph / neighbors 一致）。
export type GraphSchemaCount = components['schemas']['GraphSchemaCount'];

export type GraphSchemaResponse = components['schemas']['GraphSchemaResponse'];

export type GraphTypeCount = components['schemas']['GraphTypeCount'];

export type GraphStatisticsResponse = components['schemas']['GraphStatisticsResponse'];

export type GraphSearchItem = components['schemas']['GraphSearchItem'];

export type GraphSearchResponse = components['schemas']['GraphSearchResponse'];

export type GraphNeighborsResponse = components['schemas']['GraphNeighborsResponse'];

export type GraphSubgraphResponse = components['schemas']['GraphSubgraphResponse'];

export type GraphPathNode = components['schemas']['GraphPathNode'];

export type GraphExplorerPath = components['schemas']['GraphPath'];

export type GraphAllPathsResponse = components['schemas']['GraphAllPathsResponse'];

export type GraphQAResponse = components['schemas']['QAResponse'];

export type CFGBlock = components['schemas']['CFGBlock'];

export type CFGEdge = components['schemas']['CFGEdge'];

export type CFGData = components['schemas']['CFGResponse'];

// --- Package Graph types ---
export type PackageGraphData = components['schemas']['PackageGraphResponse'];

export type PackageNodeData = components['schemas']['PackageNode'];

export type PackageEdgeData = components['schemas']['PackageEdge'];

export type PackageStructureData = components['schemas']['PackageStructureResponse'];

export type PackageEntityData = components['schemas']['PackageEntityNode'];

export type PackageInternalEdgeData = components['schemas']['PackageInternalEdge'];

// --- Analysis types ---
export type AnalysisPackage = components['schemas']['PackageSummary'];

export type AnalysisEntity = components['schemas']['EntitySummary'];

export type AnalysisEntityDetail = components['schemas']['EntityDetail'];

export type AnalysisImports = components['schemas']['ImportRelations'];

export type AnalysisCallerInfo = components['schemas']['CallerInfo'];

export type AnalysisCallPath = components['schemas']['CallPath'];

export type AnalysisHotspot = components['schemas']['HotspotEntry'];

export type AnalysisImpactReport = components['schemas']['ImpactReport'];

export type AnalysisImplementor = components['schemas']['ImplementorInfo'];

export type AnalysisInterfaceInfo = components['schemas']['InterfaceInfo'];

export type AnalysisFieldAccess = components['schemas']['FieldAccessInfo'];

export type AnalysisWriteConflict = components['schemas']['WriteConflict'];

export type AnalysisCoupling = components['schemas']['CouplingInfo'];

export type AnalysisGoroutineLaunch = components['schemas']['GoroutineLaunch'];

/** M4 GraphBookmark — 一条用户在某项目对某节点的书签（按 qualified_name 唯一） */
export type GraphBookmark = components['schemas']['GraphBookmark'];

export type ListGraphBookmarksResponse = components['schemas']['GraphBookmarkListResponse'];

export type SnapshotDiffEntry = components['schemas']['SnapshotDiffEntry'];

export type SnapshotDiff = components['schemas']['SnapshotDiff'];

export type AnalysisSnapshot = components['schemas']['Snapshot'];

// --- Catalog types ---
export type CatalogTypeCount = components['schemas']['CatalogTypeCount'];

export type CatalogSummary = components['schemas']['CatalogSummaryResponse'];

export type CatalogEntity = components['schemas']['CatalogEntity'];

export type CatalogEntitiesResponse = components['schemas']['CatalogEntitiesResponse'];

export type CatalogEntityDetail = components['schemas']['CatalogEntityDetail'];

export type EntityRelation = components['schemas']['EntityRelation'];

export type EntityRelationsResponse = components['schemas']['EntityRelationsResponse'];

export type CypherQueryResponse = components['schemas']['CypherQueryResponse'];

export type FileGraphNode = components['schemas']['FileGraphNode'];

export type FileGraphEdge = components['schemas']['FileGraphEdge'];

export type FileGraphResponse = components['schemas']['FileGraphResponse'];

export type GraphMapInsightRequest = components['schemas']['GraphMapInsightRequest'];

export type GraphMapInsightResponse = components['schemas']['GraphMapInsightResponse'];
