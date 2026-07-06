// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: lexicon

export interface LexiconEvidence {
    source: string;
    node_id?: string;
    file?: string;
    start_line?: number;
    end_line?: number;
    anchor?: string;
}

export interface LexiconTerm {
    id: string;
    project_id: string;
    analysis_version: string;
    entry_kind: 'concept' | 'symbol' | string;
    scope: 'project' | 'module' | 'file' | string;
    scope_ref: string;
    term: string;
    category: 'concept' | 'method' | 'state' | 'methodology' | 'pattern' | string;
    definition: string;
    usage: string;
    aliases: string[];
    domain?: string;
    evidence: LexiconEvidence[];
    candidate_count: number;
    updated_at: string;
}

export interface LexiconExportFile {
    space_item_id: string;
    path: string;
    mime_type?: string;
    size?: number;
}

export interface LexiconListResponse {
    terms: LexiconTerm[];
    total: number;
    page: number;
    page_size: number;
    facets: {
        scopes: string[];
        domains: string[];
    };
    exports: {
        markdown?: LexiconExportFile;
        csv?: LexiconExportFile;
        symbols_markdown?: LexiconExportFile;
        symbols_csv?: LexiconExportFile;
    };
}
