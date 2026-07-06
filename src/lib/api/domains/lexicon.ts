import { fetchApi } from '../_client'
import type { LexiconListResponse } from '../types'

export const lexiconApi = {
    list: (projectId: string, params?: {
        page?: number;
        page_size?: number;
        scope?: string;
        scope_ref?: string;
        domain?: string;
        entry_kind?: 'concept' | 'symbol' | string;
        q?: string;
        analysis_version?: string;
    }) => {
        const searchParams = new URLSearchParams();
        if (params?.page) searchParams.set('page', String(params.page));
        if (params?.page_size) searchParams.set('page_size', String(params.page_size));
        if (params?.scope) searchParams.set('scope', params.scope);
        if (params?.scope_ref) searchParams.set('scope_ref', params.scope_ref);
        if (params?.domain) searchParams.set('domain', params.domain);
        if (params?.entry_kind) searchParams.set('entry_kind', params.entry_kind);
        if (params?.q) searchParams.set('q', params.q);
        if (params?.analysis_version) searchParams.set('analysis_version', params.analysis_version);
        const query = searchParams.toString();
        return fetchApi<LexiconListResponse>(`/projects/${projectId}/lexicon${query ? `?${query}` : ''}`);
    },
}
