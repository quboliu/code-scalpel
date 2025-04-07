package goscalpel

import tree_sitter "github.com/tree-sitter/go-tree-sitter"

// 查找指定类型的第一个子节点
func FindFirstChildByKind(
	node *tree_sitter.Node,
	kind string,
) *tree_sitter.Node {
	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(uint(i))
		if child != nil && child.Kind() == kind {
			return child
		}
	}
	return nil
}

func FindChildrenByKind(
	node *tree_sitter.Node,
	kind string,
) []*tree_sitter.Node {
	var results []*tree_sitter.Node
	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(uint(i))
		if child != nil && child.Kind() == kind {
			results = append(results, child)
		}
	}
	return results
}

// 我这个代码的实现有问题。这个从逻辑上就有问题，这个实现的是踏马的子孙节点，而不是儿子节点了。
// func FindChildrenByKind(
// 	node *tree_sitter.Node,
// 	kind string,
// ) []*tree_sitter.Node {
// 	var results []*tree_sitter.Node // 用来存储结果
// 	// 定义一个广度优先遍历, 广度优先遍历不需要递归。
// 	// var queque []*tree_sitter.Node // 用切片当队列。
// 	// 当然了，用channel当队列，肯定是有问题的。
// 	var queque chan *tree_sitter.Node          // 用channel当队列。不用interface{}, 因为不会出现别的类型。
// 	queque = make(chan *tree_sitter.Node, 100) // TODO: 可以不设置容量吗。
// 	queque <- node                             // 把当前的根节点压入队列
// 	for len(queque) > 0 {
// 		current := <-queque
// 		// current节点本地的kind已经不需要看了。需要看的是它的子节点的类型，并把子节点压入队列。
// 		for i := uint(0); i < current.ChildCount(); i++ {
// 			if current.Child(i).Kind() == kind {
// 				results = append(results, current.Child(i))
// 			}
// 			queque <- current.Child(i)
// 		}
// 	}
// 	return results
// }

// FindFirstDescendantByKind 递归查找指定类型的第一个子孙节点
func FindFirstDescendantByKind(
	node *tree_sitter.Node,
	kind string,
) *tree_sitter.Node {
	// 先检查直接子节点
	if found := FindFirstChildByKind(node, kind); found != nil {
		return found
	}

	// 如果直接子节点中没有找到，则递归检查每个子节点的子孙节点
	for i := 0; i < int(node.ChildCount()); i++ {
		child := node.Child(uint(i))
		if child != nil {
			if found := FindFirstDescendantByKind(child, kind); found != nil {
				return found
			}
		}
	}

	return nil
}

func FindDescendantsByKind(
	node *tree_sitter.Node,
	kind string,
) []*tree_sitter.Node {
	var results []*tree_sitter.Node
	// 这边用的是深度优先遍历。
	var traverse func(*tree_sitter.Node) // 这种闭包函数的有点是
	traverse = func(n *tree_sitter.Node) {
		// 检查当前节点本身是否可以匹配
		if n.Kind() == kind {
			results = append(results, n)
		}

		// 递归检查所有子节点
		for i := 0; i < int(n.ChildCount()); i++ {
			child := n.Child(uint(i))
			if child != nil {
				traverse(child)
			}
		}
	}

	traverse(node)
	return results
}
