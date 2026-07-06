import { fetchApi, resolveApiBase, ApiError } from '../_client'
import { parseSseStream } from '@/lib/sse'
import type { AnalysisCallerInfo, AnalysisCallPath, AnalysisCoupling, AnalysisEntity, AnalysisEntityDetail, AnalysisFieldAccess, AnalysisGoroutineLaunch, AnalysisHotspot, AnalysisImpactReport, AnalysisImplementor, AnalysisImports, AnalysisInterfaceInfo, AnalysisPackage, AnalysisSnapshot, AnalysisWriteConflict, CatalogEntitiesResponse, CatalogSummary, CFGData, CypherQueryResponse, EntityRelationsResponse, FileGraphResponse, GraphAllPathsResponse, GraphBookmark, GraphData, GraphLayoutCommunities, GraphLayoutRebuildResponse, GraphMapInsightRequest, GraphMapInsightResponse, GraphNeighborsResponse, GraphQAResponse, GraphSchemaResponse, GraphSearchResponse, GraphStatisticsResponse, GraphSubgraphResponse, ListGraphBookmarksResponse, PackageGraphData, PackageStructureData, SnapshotDiff } from '../types'

export const graphApi = {
    get: (projectId: string, maxNodes = 500) =>
        fetchApi<GraphData>(`/projects/${projectId}/graph?max_nodes=${maxNodes}`),
    communities: (projectId: string) =>
        fetchApi<GraphLayoutCommunities>(`/projects/${projectId}/graph/layout/communities`),
    rebuildLayout: (projectId: string) =>
        fetchApi<GraphLayoutRebuildResponse>(`/projects/${projectId}/graph/layout/rebuild`, {
            method: 'POST',
        }),
    catalogSummary: (projectId: string) =>
        fetchApi<CatalogSummary>(`/projects/${projectId}/graph/catalog/summary`),
    catalogEntities: (projectId: string, params: { type: string; page?: number; page_size?: number; search?: string }) => {
        const search = new URLSearchParams();
        search.set('type', params.type);
        if (params.page) search.set('page', String(params.page));
        if (params.page_size) search.set('page_size', String(params.page_size));
        if (params.search) search.set('search', params.search);
        return fetchApi<CatalogEntitiesResponse>(`/projects/${projectId}/graph/catalog?${search.toString()}`);
    },
    entityRelations: (projectId: string, elementId: string) =>
        fetchApi<EntityRelationsResponse>(`/projects/${projectId}/graph/catalog/entity/${encodeURIComponent(elementId)}/relations`),

    // --- Graph Explorer 六件套（elementId 命名空间）---
    schema: (projectId: string) =>
        fetchApi<GraphSchemaResponse>(`/projects/${projectId}/graph/schema`),
    statistics: (projectId: string) =>
        fetchApi<GraphStatisticsResponse>(`/projects/${projectId}/graph/statistics`),
    searchEntities: (projectId: string, params: { q: string; kind?: string; limit?: number }) => {
        const search = new URLSearchParams({ q: params.q });
        if (params.kind) search.set('kind', params.kind);
        if (params.limit) search.set('limit', String(params.limit));
        return fetchApi<GraphSearchResponse>(`/projects/${projectId}/graph/search?${search.toString()}`);
    },
    neighbors: (projectId: string, params: { ids: string[]; direction?: 'both' | 'in' | 'out'; types?: string[]; limitPerNode?: number }) => {
        const search = new URLSearchParams({ ids: params.ids.join(',') });
        if (params.direction) search.set('direction', params.direction);
        if (params.types?.length) search.set('types', params.types.join(','));
        if (params.limitPerNode) search.set('limit_per_node', String(params.limitPerNode));
        return fetchApi<GraphNeighborsResponse>(`/projects/${projectId}/graph/neighbors?${search.toString()}`);
    },
    subgraph: (projectId: string, ids: string[]) =>
        fetchApi<GraphSubgraphResponse>(`/projects/${projectId}/graph/subgraph?ids=${encodeURIComponent(ids.join(','))}`),
    qa: (projectId: string, question: string) =>
        fetchApi<GraphQAResponse>(`/projects/${projectId}/graph/qa`, {
            method: 'POST',
            body: JSON.stringify({ question }),
        }),
    communityMembers: (projectId: string, communityId: string, limit?: number) =>
        fetchApi<GraphSubgraphResponse>(`/projects/${projectId}/graph/communities/${encodeURIComponent(communityId)}/members${limit ? `?limit=${limit}` : ''}`),
    allPaths: (projectId: string, params: { from: string; to: string; maxDepth?: number; limit?: number }) => {
        const search = new URLSearchParams({ from: params.from, to: params.to });
        if (params.maxDepth) search.set('max_depth', String(params.maxDepth));
        if (params.limit) search.set('limit', String(params.limit));
        return fetchApi<GraphAllPathsResponse>(`/projects/${projectId}/graph/analysis/all-paths?${search.toString()}`);
    },
    fileGraph: (projectId: string, filePath: string) =>
        fetchApi<FileGraphResponse>(`/projects/${projectId}/graph/file?path=${encodeURIComponent(filePath)}`),
    mapInsight: (projectId: string, data: GraphMapInsightRequest) =>
        fetchApi<GraphMapInsightResponse>(`/projects/${projectId}/graph/map/insight`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),
    query: (projectId: string, cypher: string) =>
        fetchApi<CypherQueryResponse>(`/projects/${projectId}/graph/query`, {
            method: 'POST',
            body: JSON.stringify({ cypher }),
        }),

    explainStream: async function* (projectId: string, req: {
        nodes: { id: string; name: string; type: string; package?: string }[];
        edges: { source: string; target: string; type: string }[];
        locale?: string;
    }, signal?: AbortSignal): AsyncGenerator<{ event: string; data: unknown }> {
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
        const headers: HeadersInit = {
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
        };
        if (token) {
            (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
        }
        // signal 透传给 fetch：调用方 abort 时真正掐断底层连接，
        // 避免 React StrictMode 双挂载留下并发悬挂请求（root cause of "unexpected EOF"）。
        const response = await fetch(`${resolveApiBase()}/projects/${projectId}/graph/explain`, {
            method: 'POST',
            headers,
            body: JSON.stringify(req),
            signal,
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({ error: 'Unknown error' }));
            throw new ApiError(response.status, error.error || 'Request failed', error);
        }
        if (!response.body) return;
        yield* parseSseStream(response.body);
    },

    cfg: (projectId: string, functionId: string) =>
        fetchApi<CFGData>(`/projects/${projectId}/graph/cfg?function_id=${encodeURIComponent(functionId)}`),

    packageGraph: (projectId: string) =>
        fetchApi<PackageGraphData>(`/projects/${projectId}/graph/packages`),
    packageStructure: (projectId: string, packageName: string) =>
        fetchApi<PackageStructureData>(`/projects/${projectId}/graph/packages/${encodeURIComponent(packageName)}/structure`),

    // Analysis API
    analysis: {
        packages: (projectId: string, filter?: string) => {
            const params = filter ? `?filter=${encodeURIComponent(filter)}` : '';
            return fetchApi<AnalysisPackage[]>(`/projects/${projectId}/graph/analysis/packages${params}`);
        },
        packageContents: (projectId: string, pkg: string, kind?: string) => {
            const params = new URLSearchParams({ package: pkg });
            if (kind) params.set('kind', kind);
            return fetchApi<AnalysisEntity[]>(`/projects/${projectId}/graph/analysis/package-contents?${params}`);
        },
        entityDetail: (projectId: string, entityId: string) =>
            fetchApi<AnalysisEntityDetail>(`/projects/${projectId}/graph/analysis/entity?entity_id=${encodeURIComponent(entityId)}`),
        fileDeclarations: (projectId: string, file: string) =>
            fetchApi<AnalysisEntity[]>(`/projects/${projectId}/graph/analysis/file-declarations?file=${encodeURIComponent(file)}`),
        imports: (projectId: string, pkg: string, direction?: string) => {
            const params = new URLSearchParams({ package: pkg });
            if (direction) params.set('direction', direction);
            return fetchApi<AnalysisImports>(`/projects/${projectId}/graph/analysis/imports?${params}`);
        },
        transitiveDeps: (projectId: string, pkg: string, maxDepth?: number) => {
            const params = new URLSearchParams({ package: pkg });
            if (maxDepth) params.set('max_depth', String(maxDepth));
            return fetchApi<AnalysisCallerInfo[]>(`/projects/${projectId}/graph/analysis/transitive-deps?${params}`);
        },
        circularDeps: (projectId: string) =>
            fetchApi<{ cycles: string[][] }>(`/projects/${projectId}/graph/analysis/circular-deps`),
        callers: (projectId: string, functionId: string, maxDepth?: number) => {
            const params = new URLSearchParams({ function_id: functionId });
            if (maxDepth) params.set('max_depth', String(maxDepth));
            return fetchApi<AnalysisCallerInfo[]>(`/projects/${projectId}/graph/analysis/callers?${params}`);
        },
        callees: (projectId: string, functionId: string, maxDepth?: number) => {
            const params = new URLSearchParams({ function_id: functionId });
            if (maxDepth) params.set('max_depth', String(maxDepth));
            return fetchApi<AnalysisCallerInfo[]>(`/projects/${projectId}/graph/analysis/callees?${params}`);
        },
        callPath: (projectId: string, from: string, to: string, maxDepth?: number) => {
            const params = new URLSearchParams({ from, to });
            if (maxDepth) params.set('max_depth', String(maxDepth));
            return fetchApi<AnalysisCallPath>(`/projects/${projectId}/graph/analysis/call-path?${params}`);
        },
        callHotspots: (projectId: string, limit?: number) => {
            const params = limit ? `?limit=${limit}` : '';
            return fetchApi<AnalysisHotspot[]>(`/projects/${projectId}/graph/analysis/call-hotspots${params}`);
        },
        impact: (projectId: string, entityId: string, maxDepth?: number) => {
            const params = new URLSearchParams({ entity_id: entityId });
            if (maxDepth) params.set('max_depth', String(maxDepth));
            return fetchApi<AnalysisImpactReport>(`/projects/${projectId}/graph/analysis/impact?${params}`);
        },
        implementations: (projectId: string, interfaceId: string) =>
            fetchApi<AnalysisImplementor[]>(`/projects/${projectId}/graph/analysis/implementations?interface_id=${encodeURIComponent(interfaceId)}`),
        interfacesOf: (projectId: string, typeId: string) =>
            fetchApi<AnalysisInterfaceInfo[]>(`/projects/${projectId}/graph/analysis/interfaces-of?type_id=${encodeURIComponent(typeId)}`),
        fieldAccess: (projectId: string, fieldId: string) =>
            fetchApi<AnalysisFieldAccess>(`/projects/${projectId}/graph/analysis/field-access?field_id=${encodeURIComponent(fieldId)}`),
        writeConflicts: (projectId: string) =>
            fetchApi<AnalysisWriteConflict[]>(`/projects/${projectId}/graph/analysis/write-conflicts`),
        complexity: (projectId: string, minComplexity?: number, limit?: number) => {
            const params = new URLSearchParams();
            if (minComplexity) params.set('min_complexity', String(minComplexity));
            if (limit) params.set('limit', String(limit));
            const qs = params.toString();
            return fetchApi<AnalysisHotspot[]>(`/projects/${projectId}/graph/analysis/complexity${qs ? '?' + qs : ''}`);
        },
        deadCode: (projectId: string, exclude?: string) => {
            const params = exclude ? `?exclude=${encodeURIComponent(exclude)}` : '';
            return fetchApi<AnalysisEntity[]>(`/projects/${projectId}/graph/analysis/dead-code${params}`);
        },
        coupling: (projectId: string) =>
            fetchApi<AnalysisCoupling[]>(`/projects/${projectId}/graph/analysis/coupling`),
        goroutines: (projectId: string) =>
            fetchApi<AnalysisGoroutineLaunch[]>(`/projects/${projectId}/graph/analysis/goroutines`),
        snapshots: (projectId: string) =>
            fetchApi<AnalysisSnapshot[]>(`/projects/${projectId}/graph/analysis/snapshots`),
        snapshotDiff: (projectId: string, fromSnapshotId: string, toSnapshotId: string) =>
            fetchApi<SnapshotDiff>(`/projects/${projectId}/graph/analysis/snapshots/diff?from=${encodeURIComponent(fromSnapshotId)}&to=${encodeURIComponent(toSnapshotId)}`),
    },

    // M4 收藏书签（每用户 × 每项目 × 每节点 unique）
    bookmarks: {
        list: (projectId: string) =>
            fetchApi<ListGraphBookmarksResponse>(`/projects/${projectId}/graph/bookmarks`),
        create: (projectId: string, data: { node_qname: string; label?: string; tags?: string[]; notes?: string }) =>
            fetchApi<GraphBookmark>(`/projects/${projectId}/graph/bookmarks`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),
        update: (projectId: string, bookmarkId: string, data: { label?: string; tags?: string[]; notes?: string }) =>
            fetchApi<GraphBookmark>(`/projects/${projectId}/graph/bookmarks/${bookmarkId}`, {
                method: 'PATCH',
                body: JSON.stringify(data),
            }),
        remove: (projectId: string, bookmarkId: string) =>
            fetchApi<{ success: boolean }>(`/projects/${projectId}/graph/bookmarks/${bookmarkId}`, {
                method: 'DELETE',
            }),
    },
}
