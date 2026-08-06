package query

import (
	"context"

	neo4jgraph "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// FlowReader 只暴露结构画像需要的关键执行流读取面。
type FlowReader interface {
	KeyFlows(ctx context.Context, projectID string, numFlows, maxDepth, maxEdges int) ([]neo4jgraph.KeyFlowData, error)
}

// TypeSurfaceReader 只暴露结构画像需要的类型关系和接口表面读取面。
type TypeSurfaceReader interface {
	TypeRelations(ctx context.Context, projectID string, maxTypes, maxMethods int) (neo4jgraph.TypeRelations, error)
	InterfaceSurface(ctx context.Context, projectID string, maxIfaces, maxFuncs int) (neo4jgraph.InterfaceSurface, error)
}
