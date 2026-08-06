package agent

// toolCallBatch groups tool calls for execution.
type toolCallBatch struct {
	Concurrent bool           // true = safe to run in parallel
	Calls      []ContentBlock // tool_use blocks
}

// PartitionToolCalls splits tool_use blocks into batches:
//   - Consecutive concurrency-safe tools form one parallel batch
//   - Each non-safe tool is its own serial batch
//
// This mirrors Claude Code's toolOrchestration.ts partitionToolCalls.
func PartitionToolCalls(toolUses []ContentBlock, registry *ToolRegistry) []toolCallBatch {
	var batches []toolCallBatch
	var currentConcurrent []ContentBlock

	for i := range toolUses {
		tu := toolUses[i]
		tool, ok := registry.Get(tu.ToolName)
		isSafe := ok && tool.IsConcurrencySafe()

		if isSafe {
			currentConcurrent = append(currentConcurrent, tu)
		} else {
			// Flush any accumulated concurrent batch
			if len(currentConcurrent) > 0 {
				batches = append(batches, toolCallBatch{Concurrent: true, Calls: currentConcurrent})
				currentConcurrent = nil
			}
			// Non-safe tool runs alone
			batches = append(batches, toolCallBatch{Concurrent: false, Calls: []ContentBlock{tu}})
		}
	}

	// Flush remaining concurrent batch
	if len(currentConcurrent) > 0 {
		batches = append(batches, toolCallBatch{Concurrent: true, Calls: currentConcurrent})
	}

	return batches
}
