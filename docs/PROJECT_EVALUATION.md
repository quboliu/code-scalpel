# Code-Scalpel Project Evaluation

**Date:** 2026-01-19
**Evaluator:** Gemini Agent

## 1. Project Overview
`code-scalpel` is a static analysis tool designed to extract code structures (functions, methods, structs, calls) from source code. It leverages **Tree-sitter** for parsing, enabling it to be robust (handling partial code) and potentially multi-language (supporting Go, C, etc.). The project includes modules for extraction (`surgeon`), persistence (`persist`), and visualization (`artist`).

## 2. Assessment

### Strengths (Advantages)
*   **Robust Parsing Foundation (Tree-sitter):**
    *   Using Tree-sitter is a major advantage. It is fast, handles syntax errors/partial files gracefully, and provides a standardized AST across many languages. This makes the tool much more resilient than using standard library parsers (like `go/ast`) which often fail on incomplete code.
    *   It naturally supports the multi-language goal (evident in `pkg/surgeon/c`, `pkg/surgeon/python`).
*   **Modular Architecture:**
    *   The separation of concerns is clear: `surgeon` for extraction, `artist` for visualization (D2, Mermaid, etc.), and `persist` for saving data (JSON, YAML). This makes extending output formats easy.
*   **Rich Output Formats:**
    *   The ability to export to visualization formats (D2, Graphviz, Mermaid) is a unique value proposition, turning code into diagrams directly.

### Weaknesses (Defects)
*   **Poor Developer Experience (DX) for Queries:**
    *   **The Core Issue:** Queries are stored as strings inside TOML files (`query/go/*.toml`). This removes syntax highlighting, linting, and auto-completion support for S-expressions. It makes writing and debugging queries extremely difficult.
    *   **Fragility:** S-expressions are sensitive to parenthesis matching. Editing them in a TOML string is error-prone.
*   **Tight Coupling & Magic Strings:**
    *   The extraction logic (e.g., `pkg/surgeon/go/function_extractor.go`) heavily relies on hardcoded string literals (e.g., `"function.name"`, `"param.decl"`).
    *   If you rename a capture in the TOML file, the Go code breaks at *runtime*, not compile time. There is no type safety linking the query to the code.
*   **Complex Extraction Logic:**
    *   The code to map Tree-sitter captures to Go structs (e.g., `functionmatch2info_v1`) is manual, verbose, and complex. It involves manually iterating indices and handling specific capture orders, which is brittle.
*   **Code Structure:**
    *   `main.go` contains a lot of logic that should be in a CLI command handler.
    *   `TODO` comments indicate unfinished handling of complex types and edge cases.

## 3. Analysis of Query Maintenance (The User's Specific Concern)

**User Question:** *"I wrote many queries for targets, they are hard to maintain. Should I abandon this and choose another way? Can other ways achieve the effect?"*

**Evaluation:**
You are correctly identifying that the *current method of managing queries* is painful. However, the *technology* (Tree-sitter) is likely the correct choice for your goals.

### Alternative Methods Comparison

| Method | Pros | Cons | Recommendation |
| :--- | :--- | :--- | :--- |
| **Tree-sitter (Current)** | Fast, robust to syntax errors, supports many languages (C, Py, Java), industry standard for this task. | Learning curve for S-expressions. Hard to debug if not set up right. | **KEEP**, but improve tooling. |
| **Native AST (`go/ast`)** | easy to write in Go, type-safe, no new syntax to learn. | **Go Only**. Cannot support C/Python/Java easily. Fails on invalid syntax. | Use **only** if you abandon multi-language support. |
| **Regex** | Simple for trivial things. | **Impossible** for nested structures (functions, blocks). Extremely fragile. | **AVOID** completely. |
| **LSP (Language Server)** | Extremely accurate, resolves types/definitions. | Very heavy, slow startup, requires build environment. Overkill for static extraction. | **AVOID** for this tool's scope. |

### Conclusion on Alternatives
**Do not abandon Tree-sitter.** If you switch to `go/ast`, you kill the potential for C/Python support. If you switch to Regex, you will fail to parse nested code. Tree-sitter is the "Scalpel"; `go/ast` is a "Hammer".

## 4. Recommendations & Action Plan

To solve the "hard to maintain" problem without abandoning the project's strengths:

### 1. Move Queries to `.scm` Files
*   **Action:** Stop storing queries in TOML strings. Move them to `.scm` files (e.g., `query/go/function_declaration.scm`).
*   **Benefit:** Editors like VS Code (with `vscode-tree-sitter` extension) provide syntax highlighting and bracket matching for `.scm` files. This immediately makes reading/writing them easier.
*   **Implementation:** Change the code to read `.scm` files directly.

### 2. Standardize Capture Names
*   **Action:** Define constants in Go for your capture names.
    ```go
    const (
        CaptureFunctionName = "function.name"
        CaptureParamDecl    = "param.decl"
    )
    ```
*   **Benefit:** Reduces typos in the Go code.

### 3. Create a "Query Test Harness"
*   **Action:** Create a unit test that takes a snippet of code and a query, runs it, and asserts that it captures the expected text.
*   **Benefit:** You can iterate on queries using `go test` instead of running the whole application. This drastically speeds up the "Trial & Error" loop of writing S-expressions.

### 4. Simplify Extraction Logic
*   **Action:** Refactor `function_extractor.go`. Instead of complex index tracking, try to verify if a more generic mapper can be written, or at least break the huge functions into smaller, cleaner handlers for specific parts (like "extract parameters").

### Summary
The project has a strong foundation but suffers from "growing pains" in its configuration/query management. **Refactoring the query management** (moving to `.scm` files + adding tests) will solve the maintenance burden without sacrificing the power of the tool.
