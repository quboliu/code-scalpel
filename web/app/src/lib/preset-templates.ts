/**
 * Preset templates for the studio.
 * These are shown as built-in options when no user templates exist,
 * and can be used as starting points for custom templates.
 */

export interface PresetTemplate {
    name: string
    slug: string
    kind: 'document' | 'diagram'
    engine: 'markdown' | 'mermaid'
    summary: string
    tags: string[]
    systemPrompt: string
    instructionPrompt: string
    templateBody: string
}

export const PRESET_DOC_TEMPLATES: PresetTemplate[] = [
    {
        name: 'Architecture Overview',
        slug: 'architecture-overview',
        kind: 'document',
        engine: 'markdown',
        summary: 'Generate a high-level architecture overview document for the analyzed codebase.',
        tags: ['architecture', 'overview', 'documentation'],
        systemPrompt: 'You are a senior software architect. Write clear, structured technical documentation based on the code analysis data provided.',
        instructionPrompt: 'Generate a comprehensive architecture overview document for the given codebase. Focus on the overall structure, key modules, their responsibilities, and how they interact.',
        templateBody: `# {project_name} Architecture Overview

## Executive Summary

{Provide a 2-3 sentence summary of the project's architecture and purpose.}

## System Architecture

### High-Level Structure
{Describe the overall system architecture, including main layers and components.}

### Key Modules
{List and describe each major module/package with its responsibilities.}

| Module | Responsibility | Dependencies |
|--------|---------------|-------------|
| {module} | {description} | {deps} |

## Data Flow
{Describe how data flows through the system, from input to output.}

## Design Patterns
{Identify and describe key design patterns used in the codebase.}

## Dependencies
{List external dependencies and their purposes.}

## Recommendations
{Provide architectural improvement suggestions based on the analysis.}
`,
    },
    {
        name: 'Module Analysis Report',
        slug: 'module-analysis-report',
        kind: 'document',
        engine: 'markdown',
        summary: 'Deep-dive analysis of a specific module including its internal structure, dependencies, and quality metrics.',
        tags: ['module', 'analysis', 'report'],
        systemPrompt: 'You are a code analysis expert. Provide detailed, actionable insights about code modules based on graph data and source analysis.',
        instructionPrompt: 'Analyze the specified module in depth. Cover its internal structure, public API surface, dependency relationships, and potential issues.',
        templateBody: `# Module Analysis: {module_name}

## Overview
{Brief description of the module's purpose and role in the system.}

## Public API Surface
{List the exported functions, types, and interfaces.}

### Functions
| Function | Parameters | Returns | Description |
|----------|-----------|---------|-------------|
| {func} | {params} | {returns} | {desc} |

## Internal Structure
{Describe the internal organization of the module.}

## Dependencies
### Incoming (Who depends on this module)
{List modules/packages that import from this module.}

### Outgoing (What this module depends on)
{List external dependencies and internal imports.}

## Code Quality Notes
{Identify any code smells, complexity hotspots, or potential improvements.}

## Summary
{Conclude with key takeaways and recommended actions.}
`,
    },
    {
        name: 'API Reference',
        slug: 'api-reference',
        kind: 'document',
        engine: 'markdown',
        summary: 'Auto-generated API reference documentation listing all public functions, methods, and types.',
        tags: ['api', 'reference', 'functions'],
        systemPrompt: 'You are a technical writer specializing in API documentation. Write precise, developer-friendly API references.',
        instructionPrompt: 'Generate a complete API reference for the analyzed codebase. List all public functions, methods, structs, and interfaces with their signatures and descriptions.',
        templateBody: `# API Reference: {project_name}

## Packages

{For each package, list its public API.}

### {package_name}

#### Functions

\`\`\`go
func {FunctionName}({params}) {returns}
\`\`\`
{Description of what the function does.}

#### Types

\`\`\`go
type {TypeName} struct {
    {fields}
}
\`\`\`
{Description of the type.}

#### Interfaces

\`\`\`go
type {InterfaceName} interface {
    {methods}
}
\`\`\`
{Description of the interface contract.}

---

## Index
{Alphabetical index of all exported symbols.}
`,
    },
]

export const PRESET_DIAGRAM_TEMPLATES: PresetTemplate[] = [
    {
        name: 'Module Dependency Graph',
        slug: 'module-dependency-graph',
        kind: 'diagram',
        engine: 'mermaid',
        summary: 'Visualize package/module dependency relationships as a directed graph.',
        tags: ['dependency', 'modules', 'graph'],
        systemPrompt: 'You are a software visualization expert. Generate valid Mermaid diagram syntax based on code analysis data.',
        instructionPrompt: 'Generate a Mermaid flowchart showing the dependency relationships between packages/modules. Group related packages and show the direction of dependencies.',
        templateBody: `graph TD
    subgraph Core
        A[{package_a}]
        B[{package_b}]
    end

    subgraph Services
        C[{package_c}]
        D[{package_d}]
    end

    subgraph Infrastructure
        E[{package_e}]
        F[{package_f}]
    end

    A --> C
    A --> D
    B --> C
    C --> E
    D --> E
    D --> F
`,
    },
    {
        name: 'Call Flow Diagram',
        slug: 'call-flow-diagram',
        kind: 'diagram',
        engine: 'mermaid',
        summary: 'Visualize function call chains as a sequence diagram.',
        tags: ['call-flow', 'sequence', 'functions'],
        systemPrompt: 'You are a software visualization expert. Generate valid Mermaid sequence diagram syntax based on call graph data.',
        instructionPrompt: 'Generate a Mermaid sequence diagram showing the call flow for the specified entry point or use case. Include the key functions and their interactions.',
        templateBody: `sequenceDiagram
    participant Client
    participant {handler}
    participant {service}
    participant {repository}
    participant {database}

    Client->>+{handler}: Request
    {handler}->>+{service}: Process
    {service}->>+{repository}: Query
    {repository}->>+{database}: SQL
    {database}-->>-{repository}: Result
    {repository}-->>-{service}: Data
    {service}-->>-{handler}: Response
    {handler}-->>-Client: HTTP Response
`,
    },
    {
        name: 'Type Relationship Diagram',
        slug: 'type-relationship-diagram',
        kind: 'diagram',
        engine: 'mermaid',
        summary: 'Show struct/class inheritance, composition, and interface implementation relationships.',
        tags: ['types', 'class-diagram', 'relationships'],
        systemPrompt: 'You are a software visualization expert. Generate valid Mermaid class diagram syntax based on type analysis data.',
        instructionPrompt: 'Generate a Mermaid class diagram showing the relationships between key types (structs, interfaces, classes). Include fields, methods, and relationship types (inheritance, composition, implementation).',
        templateBody: `classDiagram
    class {InterfaceName} {
        <<interface>>
        +{Method1}() error
        +{Method2}() string
    }

    class {StructName} {
        -{field1} string
        -{field2} int
        +{Method1}() error
        +{Method2}() string
    }

    class {AnotherStruct} {
        -{field} {Type}
        +{Method}() {Return}
    }

    {InterfaceName} <|.. {StructName} : implements
    {StructName} *-- {AnotherStruct} : contains
`,
    },
]

export const ALL_PRESET_TEMPLATES = [...PRESET_DOC_TEMPLATES, ...PRESET_DIAGRAM_TEMPLATES]
