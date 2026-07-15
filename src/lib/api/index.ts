// Re-export all domain types (interfaces / type aliases) — 单一真源见 ./types。
export * from './types';
// Re-export client utilities（部分调用点直接消费 ApiError / API fetch helpers）。
export {
    ApiError,
    resolveApiBase,
    resolveCsApiUrl,
    fetchApiBlob,
    fetchCsApi,
    fetchCsRaw,
    fetchCsResponse,
    fetchCsEventStream,
    fetchPublicApi,
    attachCsrfHeader,
} from './_client';

// API Client
import { authApi } from './domains/auth';
import { projectsApi } from './domains/projects';
import { jobsApi } from './domains/jobs';
import { graphApi } from './domains/graph';
import { filesApi } from './domains/files';
import { codeAnnotationsApi } from './domains/codeAnnotations';
import { spaceApi } from './domains/space';
import { routinesApi } from './domains/routines';
import { hooksApi } from './domains/hooks';
import { observabilityApi } from './domains/observability';
import { studioApi } from './domains/studio';
import { marketApi } from './domains/market';
import { diagramSetsApi } from './domains/diagramSets';
import { docCollectionsApi } from './domains/docCollections';
import { documentsApi } from './domains/documents';
import { docCreationApi } from './domains/docCreation';
import { generationApi } from './domains/generation';
import { artifactsApi } from './domains/artifacts';
import { lexiconApi } from './domains/lexicon';
import { workspaceApi } from './domains/workspace';
import { agentApi } from './domains/agent';
import { codyApi } from './domains/cody';
import { diagramParadigmsApi } from './domains/diagramParadigms';
import { diagramParadigmBindingApi } from './domains/diagramParadigmBinding';
import { composerApi } from './domains/composer';
import { paradigmsApi } from './domains/paradigms';

export const api = {
    auth: authApi,
    projects: projectsApi,
    jobs: jobsApi,
    graph: graphApi,
    files: filesApi,
    codeAnnotations: codeAnnotationsApi,
    space: spaceApi,
    routines: routinesApi,
    hooks: hooksApi,
    observability: observabilityApi,
    studio: studioApi,
    market: marketApi,
    diagramSets: diagramSetsApi,
    docCollections: docCollectionsApi,
    documents: documentsApi,
    docCreation: docCreationApi,
    generation: generationApi,
    artifacts: artifactsApi,
    lexicon: lexiconApi,
    workspace: workspaceApi,
    agent: agentApi,
    cody: codyApi,
    diagramParadigms: diagramParadigmsApi,
    diagramParadigmBinding: diagramParadigmBindingApi,
    composer: composerApi,
    paradigms: paradigmsApi,
};

export default api;
