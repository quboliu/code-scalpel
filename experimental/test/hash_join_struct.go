// HashJoinCtxV2 is the hash join ctx used in hash join v2
type HashJoinCtxV2 struct {
	hashJoinCtxBase
	partitionNumber     uint
	partitionMaskOffset int
	ProbeKeyTypes       []*types.FieldType
	BuildKeyTypes       []*types.FieldType
	stats               *hashJoinRuntimeStatsV2

	RightAsBuildSide               bool
	BuildFilter                    expression.CNFExprs
	ProbeFilter                    expression.CNFExprs
	OtherCondition                 expression.CNFExprs
	hashTableContext               *hashTableContext
	hashTableMeta                  *joinTableMeta
	needScanRowTableAfterProbeDone bool

	LUsed, RUsed                                 []int
	LUsedInOtherCondition, RUsedInOtherCondition []int

	maxSpillRound int
	spillHelper   *hashJoinSpillHelper
	spillAction   *hashJoinSpillAction
}

// 这个是哈希表的上下文
// type hashTableContext struct {
// 	// rowTables is used during split partition stage, each buildWorker has
// 	// its own rowTable
// 	// rowTables[workerID][partitionID]是一个案例。
// 	// TODO: rowTables 存储的是 原始表的行数据 ，但通过哈希函数进行了分区存储。我没听懂什么叫做通过哈希函数进行分区存储。
// 	// 二维数组，每个build worker有自己的一组行表（rowTable）
// 	// 第一维：worker编号，第二维：分区编号
// 	rowTables [][]*rowTable // 这是一个恶心的注释

// 	// 哈希表主体结构，存储最终构建好的哈希表, TODO: 是全表还是每个worker自己的表。AI说是存储最终构建好的哈希表。
// 	hashTable *hashTableV2

// 	// 标签指针辅助工具，用于快速解码哈希表中的tagged pointer
// 	// 管理tagged pointer的编码/解码逻辑
// 	// 通过bit位标记实现内存压缩存储
// 	// 用于快速定位哈希表的条目
// 	// TODO: 具体怎么用还有待考察
// 	tagHelper *tagPtrHelper

// 	// 内存跟踪器，用于监控哈希表内存使用
// 	// 精确统计哈希表内存消耗
// 	// 与TiDB全局内存管理联动
// 	// 触发spill到磁盘的内存阈值判断
// 	// 这个spill的中文含义是溢写，回写。
// 	memoryTracker *memory.Tracker
// }

// // ProbeSideTupleFetcherV2 reads tuples from ProbeSideExec and send them to ProbeWorkers.
// type ProbeSideTupleFetcherV2 struct {
// 	probeSideTupleFetcherBase
// 	*HashJoinCtxV2
// 	canSkipProbeIfHashTableIsEmpty bool
// }

// // ProbeWorkerV2 is the probe worker used in hash join v2
// type ProbeWorkerV2 struct {
// 	probeWorkerBase
// 	HashJoinCtx *HashJoinCtxV2
// 	// We build individual joinProbe for each join worker when use chunk-based
// 	// execution, to avoid the concurrency of joiner.chk and joiner.selected.
// 	JoinProbe ProbeV2

// 	restoredChkBuf *chunk.Chunk
// }

// // BuildWorkerV2 is the build worker used in hash join v2
// type BuildWorkerV2 struct {
// 	buildWorkerBase
// 	HashJoinCtx    *HashJoinCtxV2
// 	BuildTypes     []*types.FieldType
// 	HasNullableKey bool
// 	WorkerID       uint
// 	builder        *rowTableBuilder
// 	restoredChkBuf *chunk.Chunk
// }

// // HashJoinV2Exec implements the hash join algorithm.
// type HashJoinV2Exec struct {
// 	exec.BaseExecutor // 这个在语法上叫做匿名嵌入。
// 	*HashJoinCtxV2

// 	ProbeSideTupleFetcher *ProbeSideTupleFetcherV2
// 	ProbeWorkers          []*ProbeWorkerV2
// 	BuildWorkers          []*BuildWorkerV2

// 	workerWg util.WaitGroupWrapper
// 	waiterWg util.WaitGroupWrapper

// 	restoredBuildInDisk []*chunk.DataInDiskByChunks
// 	restoredProbeInDisk []*chunk.DataInDiskByChunks

// 	prepared  bool
// 	inRestore bool

// 	IsGA bool

// 	isMemoryClearedForTest bool
// }

// // 一个特定分区的构建任务结构体
// type buildTask struct {
// 	partitionIdx int // 要构建的分区索引, TODO: 这个所谓的分区，它的原始分区在哪儿。
// 	segStartIdx  int // 段起始索引, TODO: 既然有索引，那就有所谓的原始段，这个原始段在哪儿。
// 	segEndIdx    int // 段结束索引
// }