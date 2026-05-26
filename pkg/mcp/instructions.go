package mcp

import (
	_ "embed" // for //go:embed directive on string variable
)

//go:embed instructions/playbook.md
var playbookMarkdown string

// Playbook returns the MCP server instructions playbook (markdown).
// Returned to clients in the initialize response via mcp.ServerOptions.Instructions.
//
// 设计参考: agentic/tasks/202605260830-v1.1-sprint-W5-P1.1-mcp-playbook/03-design.md
func Playbook() string {
	return playbookMarkdown
}
