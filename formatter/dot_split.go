package formatter

import (
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/quboliu/code-scalpel/backend/analyzer"
)

// DOTSplitByPackageFormatter splits call graph by package
type DOTSplitByPackageFormatter struct {
	OutputDir string
}

// Format writes multiple DOT files, one per package
func (f *DOTSplitByPackageFormatter) Format(result *analyzer.AnalysisResult, w io.Writer) error {
	if result.CallGraph == nil {
		return fmt.Errorf("no call graph available")
	}

	// Create output directory
	if err := os.MkdirAll(f.OutputDir, 0755); err != nil {
		return fmt.Errorf("failed to create output directory: %w", err)
	}

	// Group nodes by package
	packageNodes := make(map[string][]int)
	for _, node := range result.CallGraph.Nodes {
		pkg := node.Package
		if pkg == "" {
			pkg = "builtin"
		}
		packageNodes[pkg] = append(packageNodes[pkg], node.ID)
	}

	// Create a map of node IDs for quick lookup
	nodeSet := make(map[int]bool)
	for pkg, nodes := range packageNodes {
		for _, nodeID := range nodes {
			nodeSet[nodeID] = true
		}

		// Get edges within this package
		var packageEdges []analyzer.CallGraphEdge
		for _, edge := range result.CallGraph.Edges {
			// Include edge if both nodes are in this package
			fromInPkg := false
			toInPkg := false
			for _, nid := range nodes {
				if edge.From == nid {
					fromInPkg = true
				}
				if edge.To == nid {
					toInPkg = true
				}
			}
			if fromInPkg && toInPkg {
				packageEdges = append(packageEdges, edge)
			}
		}

		// Skip if no edges
		if len(packageEdges) == 0 {
			continue
		}

		// Create subgraph for this package
		filename := sanitizeFilename(pkg) + ".dot"
		filepath := filepath.Join(f.OutputDir, filename)
		file, err := os.Create(filepath)
		if err != nil {
			return fmt.Errorf("failed to create file %s: %w", filepath, err)
		}

		// Write DOT file
		if err := writeDOTSubgraph(file, result, nodes, packageEdges, pkg); err != nil {
			file.Close()
			return err
		}
		file.Close()

		fmt.Fprintf(w, "Created: %s (%d nodes, %d edges)\n", filename, len(nodes), len(packageEdges))
	}

	return nil
}

// DOTDepthFilterFormatter filters call graph by depth from entry points
type DOTDepthFilterFormatter struct {
	MaxDepth   int
	EntryPoint string // Function name pattern
}

// Format writes filtered DOT based on depth
func (f *DOTDepthFilterFormatter) Format(result *analyzer.AnalysisResult, w io.Writer) error {
	if result.CallGraph == nil {
		return fmt.Errorf("no call graph available")
	}

	// Find entry points
	var entryNodes []int
	for _, node := range result.CallGraph.Nodes {
		if f.EntryPoint == "" || strings.Contains(node.Function, f.EntryPoint) {
			entryNodes = append(entryNodes, node.ID)
		}
	}

	if len(entryNodes) == 0 {
		return fmt.Errorf("no entry points found matching pattern: %s", f.EntryPoint)
	}

	// Build adjacency list
	adjList := make(map[int][]int)
	for _, edge := range result.CallGraph.Edges {
		adjList[edge.From] = append(adjList[edge.From], edge.To)
	}

	// BFS to find reachable nodes within depth
	reachable := make(map[int]int) // node ID -> depth
	queue := make([]struct{ id, depth int }, 0)

	for _, entryID := range entryNodes {
		queue = append(queue, struct{ id, depth int }{entryID, 0})
		reachable[entryID] = 0
	}

	for len(queue) > 0 {
		curr := queue[0]
		queue = queue[1:]

		if curr.depth >= f.MaxDepth {
			continue
		}

		for _, next := range adjList[curr.id] {
			if _, visited := reachable[next]; !visited {
				reachable[next] = curr.depth + 1
				queue = append(queue, struct{ id, depth int }{next, curr.depth + 1})
			}
		}
	}

	// Filter nodes and edges
	var filteredNodes []int
	for nodeID := range reachable {
		filteredNodes = append(filteredNodes, nodeID)
	}

	var filteredEdges []analyzer.CallGraphEdge
	for _, edge := range result.CallGraph.Edges {
		if _, fromOK := reachable[edge.From]; fromOK {
			if _, toOK := reachable[edge.To]; toOK {
				filteredEdges = append(filteredEdges, edge)
			}
		}
	}

	// Write DOT
	fmt.Fprintf(w, "digraph callgraph {\n")
	fmt.Fprintf(w, "  rankdir=LR;\n")
	fmt.Fprintf(w, "  node [shape=box, style=rounded];\n")
	fmt.Fprintf(w, "  label=\"Depth-filtered call graph (max depth: %d, %d nodes, %d edges)\";\n\n",
		f.MaxDepth, len(filteredNodes), len(filteredEdges))

	// Write nodes with depth info
	nodeIDMap := make(map[int]*analyzer.CallGraphNode)
	for i := range result.CallGraph.Nodes {
		nodeIDMap[result.CallGraph.Nodes[i].ID] = &result.CallGraph.Nodes[i]
	}

	for _, nodeID := range filteredNodes {
		node := nodeIDMap[nodeID]
		label := node.Function
		if len(label) > 50 {
			label = label[:47] + "..."
		}
		depth := reachable[nodeID]
		fmt.Fprintf(w, "  n%d [label=\"%s\\n[depth=%d]\"];\n", nodeID, escapeLabel(label), depth)
	}

	fmt.Fprintf(w, "\n")

	// Write edges
	for _, edge := range filteredEdges {
		fmt.Fprintf(w, "  n%d -> n%d;\n", edge.From, edge.To)
	}

	fmt.Fprintf(w, "}\n")
	return nil
}

// writeDOTSubgraph writes a subgraph to the writer
func writeDOTSubgraph(w io.Writer, result *analyzer.AnalysisResult, nodeIDs []int, edges []analyzer.CallGraphEdge, pkgName string) error {
	fmt.Fprintf(w, "digraph callgraph {\n")
	fmt.Fprintf(w, "  rankdir=LR;\n")
	fmt.Fprintf(w, "  node [shape=box, style=rounded];\n")
	fmt.Fprintf(w, "  label=\"Package: %s (%d nodes, %d edges)\";\n\n", pkgName, len(nodeIDs), len(edges))

	// Create node ID map
	nodeIDMap := make(map[int]*analyzer.CallGraphNode)
	for i := range result.CallGraph.Nodes {
		nodeIDMap[result.CallGraph.Nodes[i].ID] = &result.CallGraph.Nodes[i]
	}

	// Write nodes
	for _, nodeID := range nodeIDs {
		node := nodeIDMap[nodeID]
		label := node.Function
		if len(label) > 50 {
			label = label[:47] + "..."
		}
		fmt.Fprintf(w, "  n%d [label=\"%s\"];\n", nodeID, escapeLabel(label))
	}

	fmt.Fprintf(w, "\n")

	// Write edges
	for _, edge := range edges {
		fmt.Fprintf(w, "  n%d -> n%d;\n", edge.From, edge.To)
	}

	fmt.Fprintf(w, "}\n")
	return nil
}

// sanitizeFilename converts package path to safe filename
func sanitizeFilename(pkg string) string {
	safe := strings.ReplaceAll(pkg, "/", "_")
	safe = strings.ReplaceAll(safe, ".", "_")
	return safe
}
