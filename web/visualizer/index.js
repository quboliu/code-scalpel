/**
 * Knowledge Graph Visualizer - G6 v5 Compatible
 * Supports CSV, JSON, RDF formats with hierarchical expansion
 */

// ========================================
// Global State
// ========================================
const state = {
    graph: null,
    allNodes: [],
    allEdges: [],
    visibleNodes: new Set(),
    expandedNodes: new Set(),
    nodeMap: new Map(),
    edgesBySource: new Map(),
    edgesByTarget: new Map(),
    packages: new Set(),
    maxDepth: 2,
    packageColorMap: {}
};

// Color palette for packages
const PACKAGE_COLORS = [
    '#4f46e5', '#0891b2', '#059669', '#d97706', '#dc2626',
    '#7c3aed', '#db2777', '#2563eb', '#16a34a', '#ea580c',
    '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444'
];

// ========================================
// DOM Elements
// ========================================
const elements = {
    fileInput: document.getElementById('fileInput'),
    fileName: document.getElementById('fileName'),
    searchInput: document.getElementById('searchInput'),
    searchBtn: document.getElementById('searchBtn'),
    searchResults: document.getElementById('searchResults'),
    packageFilter: document.getElementById('packageFilter'),
    maxDepth: document.getElementById('maxDepth'),
    depthValue: document.getElementById('depthValue'),
    resetBtn: document.getElementById('resetBtn'),
    graphCanvas: document.getElementById('graphCanvas'),
    emptyState: document.getElementById('emptyState'),
    nodeDetail: document.getElementById('nodeDetail'),
    detailTitle: document.getElementById('detailTitle'),
    detailContent: document.getElementById('detailContent'),
    closeDetail: document.getElementById('closeDetail'),
    totalNodes: document.getElementById('totalNodes'),
    totalEdges: document.getElementById('totalEdges'),
    visibleNodes: document.getElementById('visibleNodes')
};

// ========================================
// File Parsers
// ========================================

function parseCSV(content) {
    const lines = content.trim().split('\n');
    const nodes = new Map();
    const edges = [];

    const startIndex = lines[0].toLowerCase().includes('subject') ? 1 : 0;

    for (let i = startIndex; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const parts = parseCSVLine(line);
        if (parts.length >= 3) {
            const [subject, predicate, object] = parts;

            if (!nodes.has(subject)) {
                nodes.set(subject, createNode(subject));
            }
            if (!nodes.has(object)) {
                nodes.set(object, createNode(object));
            }

            edges.push({ source: subject, target: object, label: predicate });
        }
    }

    return { nodes: Array.from(nodes.values()), edges };
}

function parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }
    result.push(current.trim());
    return result;
}

function parseJSON(content) {
    const data = JSON.parse(content);
    const nodes = [];
    const edges = [];

    if (data.nodes && data.edges) {
        data.nodes.forEach(n => {
            nodes.push({
                id: String(n.id || n.function),
                label: n.function || n.label || String(n.id),
                package: n.package || extractPackage(n.function || n.label || '')
            });
        });

        data.edges.forEach(e => {
            edges.push({
                source: String(e.source),
                target: String(e.target),
                label: e.label || 'calls'
            });
        });
    } else if (data.elements) {
        (data.elements.nodes || []).forEach(n => {
            const d = n.data || n;
            nodes.push({
                id: d.id,
                label: d.label || d.id,
                package: d.package || extractPackage(d.label || '')
            });
        });

        (data.elements.edges || []).forEach(e => {
            const d = e.data || e;
            edges.push({
                source: d.source,
                target: d.target,
                label: d.label || 'calls'
            });
        });
    }

    return { nodes, edges };
}

function parseRDF(content) {
    const nodes = new Map();
    const edges = [];

    const lines = content.split('\n');

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('@prefix') || trimmed.startsWith('#')) {
            continue;
        }

        const callsMatch = trimmed.match(/^(\S+)\s+call:calls\s+(\S+)/);
        if (callsMatch) {
            const subject = cleanRDFName(callsMatch[1]);
            const object = cleanRDFName(callsMatch[2]);

            if (!nodes.has(subject)) {
                nodes.set(subject, createNode(subject));
            }
            if (!nodes.has(object)) {
                nodes.set(object, createNode(object));
            }

            edges.push({ source: subject, target: object, label: 'calls' });
        }
    }

    return { nodes: Array.from(nodes.values()), edges };
}

function cleanRDFName(name) {
    return name.replace(/^[a-z]+:/, '')
        .replace(/_ptr_/g, '(*')
        .replace(/_([^_]+)__/g, ').$1')
        .replace(/_/g, '.')
        .replace(/\s*\.\s*$/, '');
}

function createNode(id) {
    return { id, label: id, package: extractPackage(id) };
}

function extractPackage(funcName) {
    const match = funcName.match(/^\(\*?([^.)]+)/);
    if (match) return match[1];
    const parts = funcName.split('.');
    if (parts.length > 1) return parts[0];
    return 'unknown';
}

// ========================================
// Graph Initialization - G6 v5 API
// ========================================

function initGraph() {
    const container = elements.graphCanvas;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    // G6 v5 configuration
    state.graph = new G6.Graph({
        container: 'graphCanvas',
        width,
        height,
        autoFit: 'view',
        // G6 v5: use behaviors instead of modes
        behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
        layout: {
            type: 'force',
            preventOverlap: true,
            nodeSize: 40,
            linkDistance: 100
        },
        // G6 v5: node configuration
        node: {
            style: {
                size: 32,
                fill: '#4f46e5',
                stroke: '#fff',
                lineWidth: 2,
                labelText: (d) => shortenLabel(d.id),
                labelPlacement: 'bottom',
                labelFontSize: 10,
                labelFill: '#374151'
            },
            state: {
                hover: {
                    fill: '#6366f1',
                    shadowColor: '#4f46e5',
                    shadowBlur: 10
                },
                selected: {
                    fill: '#4338ca',
                    stroke: '#312e81',
                    lineWidth: 3
                },
                expanded: {
                    stroke: '#10b981',
                    lineWidth: 3
                }
            }
        },
        // G6 v5: edge configuration
        edge: {
            style: {
                stroke: '#d1d5db',
                lineWidth: 1,
                endArrow: true
            },
            state: {
                highlight: {
                    stroke: '#4f46e5',
                    lineWidth: 2
                }
            }
        }
    });

    // Event handlers
    state.graph.on('node:click', handleNodeClick);
    state.graph.on('node:dblclick', handleNodeDblClick);
    state.graph.on('canvas:click', handleCanvasClick);

    // Resize handler
    window.addEventListener('resize', () => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (state.graph && w && h) {
            state.graph.setSize([w, h]);
        }
    });
}

// ========================================
// Graph Operations
// ========================================

function loadGraphData(data) {
    state.allNodes = data.nodes;
    state.allEdges = data.edges;
    state.visibleNodes.clear();
    state.expandedNodes.clear();

    state.nodeMap.clear();
    state.edgesBySource.clear();
    state.edgesByTarget.clear();
    state.packages.clear();
    state.packageColorMap = {};

    let colorIndex = 0;
    data.nodes.forEach(node => {
        state.nodeMap.set(node.id, node);
        if (!state.packages.has(node.package)) {
            state.packages.add(node.package);
            state.packageColorMap[node.package] = PACKAGE_COLORS[colorIndex % PACKAGE_COLORS.length];
            colorIndex++;
        }
    });

    data.edges.forEach(edge => {
        if (!state.edgesBySource.has(edge.source)) {
            state.edgesBySource.set(edge.source, []);
        }
        state.edgesBySource.get(edge.source).push(edge);

        if (!state.edgesByTarget.has(edge.target)) {
            state.edgesByTarget.set(edge.target, []);
        }
        state.edgesByTarget.get(edge.target).push(edge);
    });

    updatePackageFilter();
    updateStats();
    elements.emptyState.classList.add('hidden');

    showTopNodes(20);
}

function showTopNodes(count) {
    const degrees = new Map();

    state.allNodes.forEach(node => {
        const outDegree = (state.edgesBySource.get(node.id) || []).length;
        const inDegree = (state.edgesByTarget.get(node.id) || []).length;
        degrees.set(node.id, outDegree + inDegree);
    });

    const sorted = Array.from(degrees.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, count);

    state.visibleNodes.clear();
    sorted.forEach(([nodeId]) => {
        state.visibleNodes.add(nodeId);
    });

    renderVisibleGraph();
}

function showNode(nodeId, expand = true) {
    if (!state.nodeMap.has(nodeId)) return;

    state.visibleNodes.add(nodeId);

    if (expand) {
        expandNode(nodeId, state.maxDepth);
    }

    renderVisibleGraph();

    setTimeout(() => {
        if (state.graph) {
            state.graph.focusElement(nodeId, { animation: true });
        }
    }, 100);
}

function expandNode(nodeId, depth = 1) {
    if (depth <= 0) return;

    state.expandedNodes.add(nodeId);
    state.visibleNodes.add(nodeId);

    const outEdges = state.edgesBySource.get(nodeId) || [];
    const inEdges = state.edgesByTarget.get(nodeId) || [];
    const selectedPackage = elements.packageFilter.value;

    outEdges.forEach(edge => {
        const targetNode = state.nodeMap.get(edge.target);
        if (targetNode && (!selectedPackage || targetNode.package === selectedPackage)) {
            state.visibleNodes.add(edge.target);
            if (depth > 1 && !state.expandedNodes.has(edge.target)) {
                expandNode(edge.target, depth - 1);
            }
        }
    });

    inEdges.forEach(edge => {
        const sourceNode = state.nodeMap.get(edge.source);
        if (sourceNode && (!selectedPackage || sourceNode.package === selectedPackage)) {
            state.visibleNodes.add(edge.source);
            if (depth > 1 && !state.expandedNodes.has(edge.source)) {
                expandNode(edge.source, depth - 1);
            }
        }
    });
}

function collapseNode(nodeId) {
    state.expandedNodes.delete(nodeId);

    const outEdges = state.edgesBySource.get(nodeId) || [];
    const nodesToRemove = new Set();

    outEdges.forEach(edge => {
        const targetId = edge.target;
        if (!isReachableWithout(targetId, nodeId)) {
            nodesToRemove.add(targetId);
            collectDescendants(targetId, nodesToRemove);
        }
    });

    nodesToRemove.forEach(id => {
        state.visibleNodes.delete(id);
        state.expandedNodes.delete(id);
    });

    renderVisibleGraph();
}

function isReachableWithout(nodeId, excludeId) {
    for (const expandedId of state.expandedNodes) {
        if (expandedId === excludeId) continue;
        const outEdges = state.edgesBySource.get(expandedId) || [];
        if (outEdges.some(e => e.target === nodeId)) {
            return true;
        }
    }
    return false;
}

function collectDescendants(nodeId, result) {
    const outEdges = state.edgesBySource.get(nodeId) || [];
    outEdges.forEach(edge => {
        if (!result.has(edge.target) && state.visibleNodes.has(edge.target)) {
            result.add(edge.target);
            collectDescendants(edge.target, result);
        }
    });
}

function renderVisibleGraph() {
    // G6 v5 data format: style in style, data in data
    const nodes = [];
    const edges = [];

    state.visibleNodes.forEach(nodeId => {
        const node = state.nodeMap.get(nodeId);
        if (node) {
            const isExpanded = state.expandedNodes.has(nodeId);
            const color = state.packageColorMap[node.package] || '#4f46e5';

            // G6 v5 format
            nodes.push({
                id: nodeId,
                data: {
                    label: node.label,
                    package: node.package
                },
                style: {
                    fill: color,
                    stroke: isExpanded ? '#10b981' : '#fff',
                    lineWidth: isExpanded ? 3 : 2,
                    labelText: shortenLabel(node.label)
                }
            });
        }
    });

    state.allEdges.forEach(edge => {
        if (state.visibleNodes.has(edge.source) && state.visibleNodes.has(edge.target)) {
            edges.push({
                id: `${edge.source}-${edge.target}`,
                source: edge.source,
                target: edge.target,
                data: { label: edge.label }
            });
        }
    });

    // G6 v5: use setData + render
    state.graph.setData({ nodes, edges });
    state.graph.render();

    updateStats();
}

function shortenLabel(label) {
    if (!label) return '';
    if (label.length > 20) {
        const parts = label.split('.');
        if (parts.length > 1) {
            return '...' + parts[parts.length - 1].substring(0, 15);
        }
        return label.substring(0, 17) + '...';
    }
    return label;
}

// ========================================
// Event Handlers
// ========================================

function handleNodeClick(e) {
    const nodeId = e.target.id;
    if (!nodeId) return;

    if (state.expandedNodes.has(nodeId)) {
        collapseNode(nodeId);
    } else {
        expandNode(nodeId, 1);
        renderVisibleGraph();
    }

    showNodeDetail(nodeId);
}

function handleNodeDblClick(e) {
    const nodeId = e.target.id;
    if (!nodeId) return;

    state.visibleNodes.clear();
    state.expandedNodes.clear();
    showNode(nodeId, true);
}

function handleCanvasClick() {
    hideNodeDetail();
}

// ========================================
// Search
// ========================================

function searchNodes(query) {
    if (!query || query.length < 2) {
        elements.searchResults.innerHTML = '';
        return;
    }

    const lowerQuery = query.toLowerCase();
    const results = state.allNodes
        .filter(n => n.label.toLowerCase().includes(lowerQuery))
        .slice(0, 20);

    elements.searchResults.innerHTML = results.map(node => `
        <div class="search-result-item" data-id="${escapeHtml(node.id)}">
            ${escapeHtml(node.label)}
        </div>
    `).join('');

    elements.searchResults.querySelectorAll('.search-result-item').forEach(item => {
        item.addEventListener('click', () => {
            const nodeId = item.dataset.id;
            state.visibleNodes.clear();
            state.expandedNodes.clear();
            showNode(nodeId, true);
            elements.searchResults.innerHTML = '';
            elements.searchInput.value = '';
        });
    });
}

// ========================================
// Node Detail
// ========================================

function showNodeDetail(nodeId) {
    const node = state.nodeMap.get(nodeId);
    if (!node) return;

    elements.detailTitle.textContent = node.label;

    const outEdges = state.edgesBySource.get(nodeId) || [];
    const inEdges = state.edgesByTarget.get(nodeId) || [];

    let html = `
        <div class="detail-row">
            <span class="detail-label">Package</span>
            <span class="detail-value">${escapeHtml(node.package)}</span>
        </div>
        <div class="detail-row">
            <span class="detail-label">调用</span>
            <span class="detail-value">${outEdges.length} 个函数</span>
        </div>
        <div class="detail-row">
            <span class="detail-label">被调用</span>
            <span class="detail-value">${inEdges.length} 次</span>
        </div>
    `;

    if (outEdges.length > 0) {
        html += `
            <div class="connections-list">
                <h4>📤 调用 (${outEdges.length})</h4>
                ${outEdges.slice(0, 10).map(e => `
                    <div class="connection-item" data-id="${escapeHtml(e.target)}">
                        → ${escapeHtml(shortenLabel(e.target))}
                    </div>
                `).join('')}
            </div>
        `;
    }

    if (inEdges.length > 0) {
        html += `
            <div class="connections-list">
                <h4>📥 被调用 (${inEdges.length})</h4>
                ${inEdges.slice(0, 10).map(e => `
                    <div class="connection-item" data-id="${escapeHtml(e.source)}">
                        ← ${escapeHtml(shortenLabel(e.source))}
                    </div>
                `).join('')}
            </div>
        `;
    }

    elements.detailContent.innerHTML = html;
    elements.nodeDetail.classList.remove('hidden');

    elements.detailContent.querySelectorAll('.connection-item').forEach(item => {
        item.addEventListener('click', () => {
            showNode(item.dataset.id, true);
        });
    });
}

function hideNodeDetail() {
    elements.nodeDetail.classList.add('hidden');
}

// ========================================
// UI Updates
// ========================================

function updatePackageFilter() {
    const options = ['<option value="">全部包</option>'];
    Array.from(state.packages).sort().forEach(pkg => {
        options.push(`<option value="${escapeHtml(pkg)}">${escapeHtml(pkg)}</option>`);
    });
    elements.packageFilter.innerHTML = options.join('');
}

function updateStats() {
    elements.totalNodes.textContent = state.allNodes.length;
    elements.totalEdges.textContent = state.allEdges.length;
    elements.visibleNodes.textContent = state.visibleNodes.size;
}

function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// ========================================
// File Handling
// ========================================

function handleFileUpload(file) {
    const reader = new FileReader();

    reader.onload = (e) => {
        const content = e.target.result;
        let data;

        try {
            const fileName = file.name.toLowerCase();

            if (fileName.endsWith('.csv')) {
                data = parseCSV(content);
            } else if (fileName.endsWith('.json')) {
                data = parseJSON(content);
            } else if (fileName.endsWith('.rdf') || fileName.endsWith('.ttl')) {
                data = parseRDF(content);
            } else {
                if (content.trim().startsWith('{')) {
                    data = parseJSON(content);
                } else if (content.includes('@prefix')) {
                    data = parseRDF(content);
                } else {
                    data = parseCSV(content);
                }
            }

            if (!data || data.nodes.length === 0) {
                alert('未能解析出节点数据，请检查文件格式');
                return;
            }

            elements.fileName.textContent = file.name;
            loadGraphData(data);

        } catch (err) {
            console.error('Parse error:', err);
            alert('文件解析失败: ' + err.message);
        }
    };

    reader.readAsText(file);
}

// ========================================
// Event Bindings
// ========================================

elements.fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        handleFileUpload(e.target.files[0]);
    }
});

elements.searchBtn.addEventListener('click', () => {
    searchNodes(elements.searchInput.value);
});

elements.searchInput.addEventListener('keyup', (e) => {
    searchNodes(elements.searchInput.value);
});

elements.maxDepth.addEventListener('input', (e) => {
    state.maxDepth = parseInt(e.target.value);
    elements.depthValue.textContent = `${state.maxDepth} 层`;
});

elements.packageFilter.addEventListener('change', () => {
    if (state.visibleNodes.size > 0) {
        const currentNodes = Array.from(state.visibleNodes).slice(0, 5);
        state.visibleNodes.clear();
        state.expandedNodes.clear();
        currentNodes.forEach(nodeId => showNode(nodeId, true));
    }
});

elements.resetBtn.addEventListener('click', () => {
    state.visibleNodes.clear();
    state.expandedNodes.clear();
    showTopNodes(20);
    hideNodeDetail();
});

elements.closeDetail.addEventListener('click', hideNodeDetail);

// ========================================
// Initialize
// ========================================

document.addEventListener('DOMContentLoaded', () => {
    initGraph();
});
