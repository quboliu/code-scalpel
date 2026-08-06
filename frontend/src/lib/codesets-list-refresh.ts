export const CODESETS_ANALYSIS_POLL_INTERVAL_MS = 5_000

export function shouldPollCodesetsList(data: unknown) {
    if (!data || typeof data !== 'object' || !('projects' in data)) return false
    const projects = (data as { projects?: unknown }).projects
    if (!Array.isArray(projects)) return false
    return projects.some((project) => (
        Boolean(project)
        && typeof project === 'object'
        && (project as { analysis_status?: unknown }).analysis_status === 'analyzing'
    ))
}
