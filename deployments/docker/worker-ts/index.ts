import * as fs from "fs";
import * as path from "path";
import * as protobuf from "protobufjs";
import * as ts from "typescript";

type NodeType =
  | "NODE_TYPE_PACKAGE"
  | "NODE_TYPE_FILE"
  | "NODE_TYPE_CLASS"
  | "NODE_TYPE_INTERFACE"
  | "NODE_TYPE_ENUM"
  | "NODE_TYPE_FUNCTION"
  | "NODE_TYPE_METHOD"
  | "NODE_TYPE_FIELD"
  | "NODE_TYPE_PARAMETER"
  | "NODE_TYPE_NAMED_TYPE"
  | "NODE_TYPE_TYPE_ALIAS";

type EdgeType =
  | "EDGE_TYPE_CONTAINS"
  | "EDGE_TYPE_DEFINES"
  | "EDGE_TYPE_CALLS"
  | "EDGE_TYPE_IMPORTS"
  | "EDGE_TYPE_EXTENDS"
  | "EDGE_TYPE_IMPLEMENTS"
  | "EDGE_TYPE_ACCEPTS"
  | "EDGE_TYPE_RETURNS"
  | "EDGE_TYPE_REFERENCES"
  | "EDGE_TYPE_FIELD_OF_TYPE";

interface IRLocation {
  filePath: string;
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
}

interface IRNode {
  id: string;
  type: NodeType;
  name: string;
  qualifiedName: string;
  location?: IRLocation;
  properties: Record<string, string>;
}

interface IREdge {
  sourceId: string;
  targetId: string;
  type: EdgeType;
  properties: Record<string, string>;
}

interface CLIOptions {
  source: string;
  emit: "proto";
}

const ANALYZER_VERSION = "typescript-tsc-v1";
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mts", ".cts", ".mjs", ".cjs"]);
const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", "coverage", ".next", "out"]);
const TO_ONE_EDGE_TYPES = new Set<EdgeType>(["EDGE_TYPE_ACCEPTS", "EDGE_TYPE_FIELD_OF_TYPE"]);

class Emitter {
  private nodes = new Map<string, IRNode>();
  private edges = new Map<string, IREdge>();
  private declarationNodes = new Map<ts.Declaration, string>();
  private packageId: string;
  private fileIds = new Map<string, string>();
  private externalTypes = new Map<string, string>();
  private sourceRoot: string;
  private checker: ts.TypeChecker;
  private program: ts.Program;
  private linesOfCode = 0;

  constructor(sourceRoot: string, program: ts.Program, checker: ts.TypeChecker) {
    this.sourceRoot = sourceRoot;
    this.program = program;
    this.checker = checker;
    const packageName = path.basename(sourceRoot) || "root";
    this.packageId = `package:${stableKey(packageName)}`;
    this.addNode({
      id: this.packageId,
      type: "NODE_TYPE_PACKAGE",
      name: packageName,
      qualifiedName: packageName,
      properties: { provenance: "static" },
    });
  }

  emit(): Record<string, unknown> {
    const sourceFiles = this.program
      .getSourceFiles()
      .filter((file) => !file.isDeclarationFile && isUnderRoot(file.fileName, this.sourceRoot));

    for (const file of sourceFiles) {
      this.registerFile(file);
    }
    for (const file of sourceFiles) {
      this.registerDeclarations(file);
    }
    for (const file of sourceFiles) {
      this.registerRelations(file);
    }

    const nodes = Array.from(this.nodes.values());
    const edges = Array.from(this.edges.values());
    return {
      language: this.detectLanguage(sourceFiles),
      analyzerVersion: ANALYZER_VERSION,
      analyzedAt: timestampNow(),
      nodes,
      edges,
      metrics: {
        totalFiles: sourceFiles.length,
        totalLines: this.linesOfCode,
        totalNodes: nodes.length,
        totalEdges: edges.length,
        durationMs: 0,
        nodesByType: countBy(nodes, (node) => shortNodeType(node.type)),
        edgesByType: countBy(edges, (edge) => shortEdgeType(edge.type)),
      },
    };
  }

  private detectLanguage(sourceFiles: ts.SourceFile[]): string {
    const hasTS = sourceFiles.some((file) => [".ts", ".tsx", ".mts", ".cts"].includes(path.extname(file.fileName)) && !file.fileName.endsWith(".d.ts"));
    return hasTS ? "typescript" : "javascript";
  }

  private registerFile(file: ts.SourceFile): void {
    const rel = relativePath(this.sourceRoot, file.fileName);
    const id = `file:${stableKey(rel)}`;
    this.fileIds.set(file.fileName, id);
    this.linesOfCode += file.text.split(/\r\n|\r|\n/).length;
    this.addNode({
      id,
      type: "NODE_TYPE_FILE",
      name: path.basename(file.fileName),
      qualifiedName: rel,
      location: {
        filePath: rel,
        startLine: 1,
        startColumn: 1,
        endLine: file.getLineAndCharacterOfPosition(file.end).line + 1,
        endColumn: file.getLineAndCharacterOfPosition(file.end).character + 1,
      },
      properties: { provenance: "static" },
    });
    this.addEdge(this.packageId, id, "EDGE_TYPE_CONTAINS");
  }

  private registerDeclarations(file: ts.SourceFile): void {
    const visit = (node: ts.Node): void => {
      if (ts.isClassDeclaration(node) && node.name) {
        const id = this.addNamedDeclaration(node, "NODE_TYPE_CLASS", node.name.text, this.fileId(file));
        this.registerClassMembers(node, id);
      } else if (ts.isInterfaceDeclaration(node)) {
        const id = this.addNamedDeclaration(node, "NODE_TYPE_INTERFACE", node.name.text, this.fileId(file));
        for (const member of node.members) {
          if (ts.isMethodSignature(member) || ts.isPropertySignature(member)) {
            this.addMemberDeclaration(member, id);
          }
        }
      } else if (ts.isEnumDeclaration(node)) {
        this.addNamedDeclaration(node, "NODE_TYPE_ENUM", node.name.text, this.fileId(file));
      } else if (ts.isFunctionDeclaration(node) && node.name) {
        const id = this.addNamedDeclaration(node, "NODE_TYPE_FUNCTION", node.name.text, this.fileId(file));
        this.registerParameters(node, id);
      } else if (ts.isTypeAliasDeclaration(node)) {
        this.addNamedDeclaration(node, "NODE_TYPE_TYPE_ALIAS", node.name.text, this.fileId(file));
      } else if (ts.isVariableDeclaration(node) && node.name && ts.isIdentifier(node.name) && node.initializer && isFunctionExpression(node.initializer)) {
        const id = this.addFunctionExpression(node.initializer, node.name.text, this.fileId(file));
        this.declarationNodes.set(node, id);
        this.registerParameters(node.initializer, id);
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }

  private registerRelations(file: ts.SourceFile): void {
    const stack: string[] = [];
    const visit = (node: ts.Node): void => {
      const functionId = this.functionIdFor(node);
      if (functionId) {
        stack.push(functionId);
      }

      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const target = this.externalPackage(node.moduleSpecifier.text);
        this.addEdge(this.fileId(file), target, "EDGE_TYPE_IMPORTS");
      } else if ((ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node)) && node.heritageClauses) {
        this.registerHeritage(node);
      } else if (ts.isCallExpression(node)) {
        const sourceId = stack[stack.length - 1];
        const targetId = this.resolvedCallTarget(node);
        if (sourceId && targetId) {
          this.addEdge(sourceId, targetId, "EDGE_TYPE_CALLS", { site: locationString(this.sourceRoot, node) });
        }
      } else if (isFunctionLikeWithBodyOrSignature(node)) {
        const owner = this.declarationNodes.get(node as ts.Declaration);
        if (owner) {
          this.registerSignatureTypes(node, owner);
        }
      } else if ((ts.isPropertyDeclaration(node) || ts.isPropertySignature(node)) && node.type) {
        const fieldId = this.declarationNodes.get(node);
        const typeId = this.typeNodeForTypeNode(node.type);
        if (fieldId && typeId) {
          this.addEdge(fieldId, typeId, "EDGE_TYPE_FIELD_OF_TYPE");
        }
      }

      ts.forEachChild(node, visit);
      if (functionId) {
        stack.pop();
      }
    };
    visit(file);
  }

  private registerClassMembers(node: ts.ClassDeclaration, ownerId: string): void {
    for (const member of node.members) {
      if (ts.isMethodDeclaration(member) || ts.isPropertyDeclaration(member)) {
        this.addMemberDeclaration(member, ownerId);
      }
    }
  }

  private addMemberDeclaration(node: ts.MethodDeclaration | ts.PropertyDeclaration | ts.MethodSignature | ts.PropertySignature, ownerId: string): string | undefined {
    if (!node.name) {
      return undefined;
    }
    const name = propertyNameText(node.name);
    if (!name) {
      return undefined;
    }
    const type: NodeType = ts.isMethodDeclaration(node) || ts.isMethodSignature(node) ? "NODE_TYPE_METHOD" : "NODE_TYPE_FIELD";
    const id = this.addNamedDeclaration(node, type, name, ownerId);
    this.addEdge(ownerId, id, "EDGE_TYPE_DEFINES");
    if (ts.isMethodDeclaration(node) || ts.isMethodSignature(node)) {
      this.registerParameters(node, id);
    }
    return id;
  }

  private registerParameters(node: ts.SignatureDeclarationBase, ownerId: string): void {
    for (const param of node.parameters) {
      const name = bindingNameText(param.name);
      const id = this.addNamedDeclaration(param, "NODE_TYPE_PARAMETER", name, ownerId);
      this.addEdge(ownerId, id, "EDGE_TYPE_DEFINES");
      if (param.type) {
        const typeId = this.typeNodeForTypeNode(param.type);
        if (typeId) {
          this.addEdge(id, typeId, "EDGE_TYPE_ACCEPTS");
        }
      }
    }
  }

  private registerSignatureTypes(node: ts.SignatureDeclarationBase, ownerId: string): void {
    if (node.type) {
      const returnType = this.typeNodeForTypeNode(node.type);
      if (returnType) {
        this.addEdge(ownerId, returnType, "EDGE_TYPE_RETURNS");
      }
    }
    for (const param of node.parameters) {
      const paramId = this.declarationNodes.get(param);
      if (paramId && param.type) {
        const typeId = this.typeNodeForTypeNode(param.type);
        if (typeId) {
          this.addEdge(paramId, typeId, "EDGE_TYPE_ACCEPTS");
        }
      }
    }
  }

  private registerHeritage(node: ts.ClassDeclaration | ts.InterfaceDeclaration): void {
    const ownerId = this.declarationNodes.get(node);
    if (!ownerId || !node.heritageClauses) {
      return;
    }
    for (const clause of node.heritageClauses) {
      for (const type of clause.types) {
        const targetId = this.typeNodeForExpression(type.expression, ts.isInterfaceDeclaration(node) ? "NODE_TYPE_INTERFACE" : clause.token === ts.SyntaxKind.ExtendsKeyword ? "NODE_TYPE_CLASS" : "NODE_TYPE_INTERFACE");
        if (!targetId) {
          continue;
        }
        if (clause.token === ts.SyntaxKind.ExtendsKeyword) {
          this.addEdge(ownerId, targetId, "EDGE_TYPE_EXTENDS");
        } else if (clause.token === ts.SyntaxKind.ImplementsKeyword) {
          this.addEdge(ownerId, targetId, "EDGE_TYPE_IMPLEMENTS");
        }
      }
    }
  }

  private resolvedCallTarget(node: ts.CallExpression): string | undefined {
    const signature = this.checker.getResolvedSignature(node);
    const declaration = signature?.declaration;
    if (declaration) {
      const direct = this.declarationNodes.get(declaration);
      if (direct) {
        return direct;
      }
      if (isFunctionLikeWithBodyOrSignature(declaration)) {
        return this.addFunctionLikeDeclaration(declaration);
      }
    }
    const symbol = this.checker.getSymbolAtLocation(callExpressionName(node.expression));
    const symbolDeclaration = symbol?.valueDeclaration ?? symbol?.declarations?.[0];
    if (symbolDeclaration) {
      return this.declarationNodes.get(symbolDeclaration);
    }
    return undefined;
  }

  private addFunctionLikeDeclaration(node: ts.SignatureDeclarationBase): string | undefined {
    if (ts.isFunctionDeclaration(node) && node.name) {
      const id = this.addNamedDeclaration(node, "NODE_TYPE_FUNCTION", node.name.text, this.fileId(node.getSourceFile()));
      this.registerParameters(node, id);
      return id;
    }
    if ((ts.isMethodDeclaration(node) || ts.isMethodSignature(node)) && node.name) {
      const owner = this.ownerIdForMember(node);
      return owner ? this.addMemberDeclaration(node, owner) : undefined;
    }
    return undefined;
  }

  private addFunctionExpression(node: ts.FunctionExpression | ts.ArrowFunction, name: string, ownerId: string): string {
    const file = node.getSourceFile();
    const id = `function:${stableKey(`${relativePath(this.sourceRoot, file.fileName)}::${name}@${node.getStart(file)}`)}`;
    this.addNode({
      id,
      type: "NODE_TYPE_FUNCTION",
      name,
      qualifiedName: `${relativePath(this.sourceRoot, file.fileName)}.${name}`,
      location: locationOf(this.sourceRoot, node),
      properties: { provenance: "static", syntax_kind: ts.SyntaxKind[node.kind] },
    });
    this.declarationNodes.set(node, id);
    this.addEdge(ownerId, id, "EDGE_TYPE_CONTAINS");
    return id;
  }

  private addNamedDeclaration(node: ts.Declaration, type: NodeType, name: string, ownerId: string): string {
    const file = node.getSourceFile();
    const rel = relativePath(this.sourceRoot, file.fileName);
    const qname = `${rel}.${name}`;
    const id = `${nodeTypePrefix(type)}:${stableKey(`${qname}@${node.getStart(file)}`)}`;
    this.addNode({
      id,
      type,
      name,
      qualifiedName: qname,
      location: locationOf(this.sourceRoot, node),
      properties: { provenance: "static", syntax_kind: ts.SyntaxKind[node.kind] },
    });
    this.declarationNodes.set(node, id);
    if (type === "NODE_TYPE_CLASS" || type === "NODE_TYPE_INTERFACE" || type === "NODE_TYPE_ENUM" || type === "NODE_TYPE_FUNCTION" || type === "NODE_TYPE_TYPE_ALIAS") {
      this.addEdge(ownerId, id, "EDGE_TYPE_CONTAINS");
    }
    return id;
  }

  private typeNodeForTypeNode(typeNode: ts.TypeNode): string | undefined {
    if (isPrimitiveTypeNode(typeNode)) {
      return undefined;
    }
    const symbol = this.checker.getSymbolAtLocation(typeNode);
    const declaration = symbol?.valueDeclaration ?? symbol?.declarations?.[0];
    if (declaration) {
      const existing = this.declarationNodes.get(declaration);
      if (existing) {
        return existing;
      }
    }
    return this.externalType(typeNode.getText(), "NODE_TYPE_NAMED_TYPE");
  }

  private typeNodeForExpression(expression: ts.Expression, fallbackType: NodeType): string | undefined {
    const symbol = this.checker.getSymbolAtLocation(expression);
    const declaration = symbol?.valueDeclaration ?? symbol?.declarations?.[0];
    if (declaration) {
      const existing = this.declarationNodes.get(declaration);
      if (existing) {
        return existing;
      }
    }
    return this.externalType(expression.getText(), fallbackType);
  }

  private externalPackage(name: string): string {
    const id = `package:external:${stableKey(name)}`;
    this.addNode({
      id,
      type: "NODE_TYPE_PACKAGE",
      name,
      qualifiedName: name,
      properties: { provenance: "static", external: "true" },
    });
    return id;
  }

  private externalType(name: string, type: NodeType): string {
    const normalized = name.replace(/\s+/g, " ").trim();
    const key = `${type}:${normalized}`;
    const existing = this.externalTypes.get(key);
    if (existing) {
      return existing;
    }
    const id = `${nodeTypePrefix(type)}:external:${stableKey(normalized)}`;
    this.externalTypes.set(key, id);
    this.addNode({
      id,
      type,
      name: normalized,
      qualifiedName: normalized,
      properties: { provenance: "static", external: "true" },
    });
    return id;
  }

  private ownerIdForMember(node: ts.ClassElement | ts.TypeElement): string | undefined {
    let current: ts.Node | undefined = node.parent;
    while (current) {
      if (ts.isClassDeclaration(current) || ts.isInterfaceDeclaration(current)) {
        return this.declarationNodes.get(current);
      }
      current = current.parent;
    }
    return undefined;
  }

  private functionIdFor(node: ts.Node): string | undefined {
    if (isFunctionLikeWithBodyOrSignature(node)) {
      return this.declarationNodes.get(node as ts.Declaration);
    }
    if (ts.isVariableDeclaration(node)) {
      return this.declarationNodes.get(node);
    }
    return undefined;
  }

  private fileId(file: ts.SourceFile): string {
    let id = this.fileIds.get(file.fileName);
    if (id) {
      return id;
    }
    // 懒注册：AST 遍历过程中可能引用源码根外的 .d.ts（TypeScript 自带 lib.*.d.ts /
    // node_modules 类型定义）。这些文件没在 registerFile 主循环登记，但 type checker
    // 解析签名时还是会回到它们。为了让 fileId() 不抛错，按需在此补 FILE 节点 +
    // 一条 PACKAGE→FILE CONTAINS 边。standard lib / node_modules 走 provenance=external。
    const rel = relativePath(this.sourceRoot, file.fileName);
    id = `file:${stableKey(file.fileName)}`;
    this.fileIds.set(file.fileName, id);
    this.addNode({
      id,
      type: "NODE_TYPE_FILE",
      name: path.basename(file.fileName),
      qualifiedName: rel,
      location: {
        filePath: rel,
        startLine: 1,
        startColumn: 1,
        endLine: file.getLineAndCharacterOfPosition(file.end).line + 1,
        endColumn: file.getLineAndCharacterOfPosition(file.end).character + 1,
      },
      properties: { provenance: "external" },
    });
    this.addEdge(this.packageId, id, "EDGE_TYPE_CONTAINS");
    return id;
  }

  private addNode(node: IRNode): void {
    if (!this.nodes.has(node.id)) {
      this.nodes.set(node.id, sanitizeNode(node));
    }
  }

  private addEdge(sourceId: string, targetId: string, type: EdgeType, properties: Record<string, string> = {}): void {
    if (!sourceId || !targetId || sourceId === targetId) {
      return;
    }
    if (!this.nodes.has(sourceId) || !this.nodes.has(targetId)) {
      return;
    }
    const props: Record<string, string> = { provenance: "static", ...properties };
    if (TO_ONE_EDGE_TYPES.has(type)) {
      const prefix = `${type}:${sourceId}:`;
      for (const key of this.edges.keys()) {
        if (key.startsWith(prefix)) {
          return;
        }
      }
    }
    const key = `${type}:${sourceId}:${targetId}:${props.site ?? ""}`;
    if (!this.edges.has(key)) {
      this.edges.set(key, { sourceId, targetId, type, properties: sanitizeProperties(props) });
    }
  }
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const started = Date.now();
  const sourceRoot = path.resolve(options.source);
  const program = createProgram(sourceRoot);
  const checker = program.getTypeChecker();
  const emitter = new Emitter(sourceRoot, program, checker);
  const result = emitter.emit();
  const metrics = result.metrics as Record<string, unknown>;
  metrics.durationMs = Date.now() - started;

  const root = await loadProto();
  const AnalysisResult = root.lookupType("codescalpel.ir.v1.AnalysisResult");
  const message = AnalysisResult.fromObject(result);
  const err = AnalysisResult.verify(message);
  if (err) {
    throw new Error(`invalid AnalysisResult: ${err}`);
  }
  const buffer = AnalysisResult.encode(message).finish();
  process.stdout.write(buffer);
}

function parseArgs(args: string[]): CLIOptions {
  let source = "";
  let emit = "proto";
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--source") {
      source = args[++i] ?? "";
    } else if (arg === "--emit") {
      emit = args[++i] ?? "";
    } else if (arg === "--help" || arg === "-h") {
      throw new Error("usage: node index.js --source <path> --emit proto");
    }
  }
  if (!source) {
    throw new Error("missing --source <path>");
  }
  if (emit !== "proto") {
    throw new Error(`unsupported --emit ${emit}; only proto is supported`);
  }
  return { source, emit: "proto" };
}

function createProgram(sourceRoot: string): ts.Program {
  const directConfigPath = path.join(sourceRoot, "tsconfig.json");
  const configPath = ts.sys.fileExists(directConfigPath) ? directConfigPath : undefined;
  if (configPath) {
    const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
    if (configFile.error) {
      throw new Error(formatDiagnostic(configFile.error));
    }
    const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, path.dirname(configPath), {
      allowJs: true,
      checkJs: false,
      noEmit: true,
      skipLibCheck: true,
    }, configPath);
    return ts.createProgram(parsed.fileNames, parsed.options);
  }

  const files = scanSourceFiles(sourceRoot);
  return ts.createProgram(files, {
    allowJs: true,
    checkJs: false,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
  });
}

function scanSourceFiles(root: string): string[] {
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) {
          walk(path.join(dir, entry.name));
        }
        continue;
      }
      if (entry.isFile() && SOURCE_EXTENSIONS.has(path.extname(entry.name)) && !entry.name.endsWith(".d.ts")) {
        files.push(path.join(dir, entry.name));
      }
    }
  };
  walk(root);
  return files;
}

async function loadProto(): Promise<protobuf.Root> {
  const protoPath = findProtoPath();
  const root = new protobuf.Root();
  const protobufRoot = path.dirname(require.resolve("protobufjs/package.json"));
  root.resolvePath = (origin, target) => {
    if (target.startsWith("google/protobuf/")) {
      return path.join(protobufRoot, target);
    }
    if (path.isAbsolute(target)) {
      return target;
    }
    return path.resolve(path.dirname(origin), target);
  };
  await root.load(protoPath, { keepCase: false });
  root.resolveAll();
  return root;
}

function findProtoPath(): string {
  const candidates = [
    process.env.TS_WORKER_PROTO ?? "",
    path.resolve(__dirname, "../proto/ir/v1/analysis.proto"),
    path.resolve(process.cwd(), "proto/ir/v1/analysis.proto"),
    path.resolve(process.cwd(), "../../../proto/ir/v1/analysis.proto"),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(`analysis.proto not found; tried ${candidates.join(", ")}`);
}

function isUnderRoot(fileName: string, root: string): boolean {
  const relative = path.relative(root, fileName);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function relativePath(root: string, fileName: string): string {
  return path.relative(root, fileName).split(path.sep).join("/");
}

function locationOf(root: string, node: ts.Node): IRLocation {
  const file = node.getSourceFile();
  const start = file.getLineAndCharacterOfPosition(node.getStart(file));
  const end = file.getLineAndCharacterOfPosition(node.getEnd());
  return {
    filePath: relativePath(root, file.fileName),
    startLine: start.line + 1,
    startColumn: start.character + 1,
    endLine: end.line + 1,
    endColumn: end.character + 1,
  };
}

function locationString(root: string, node: ts.Node): string {
  const loc = locationOf(root, node);
  return `${loc.filePath}:${loc.startLine}:${loc.startColumn}`;
}

function propertyNameText(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) || ts.isPrivateIdentifier(name)) {
    return name.text;
  }
  return undefined;
}

function bindingNameText(name: ts.BindingName): string {
  return ts.isIdentifier(name) ? name.text : name.getText();
}

function isFunctionExpression(node: ts.Node): node is ts.FunctionExpression | ts.ArrowFunction {
  return ts.isFunctionExpression(node) || ts.isArrowFunction(node);
}

function isFunctionLikeWithBodyOrSignature(node: ts.Node): node is ts.SignatureDeclarationBase {
  return ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isMethodSignature(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node);
}

function callExpressionName(node: ts.Expression): ts.Node {
  if (ts.isPropertyAccessExpression(node)) {
    return node.name;
  }
  return node;
}

function isPrimitiveTypeNode(node: ts.TypeNode): boolean {
  return node.kind === ts.SyntaxKind.StringKeyword ||
    node.kind === ts.SyntaxKind.NumberKeyword ||
    node.kind === ts.SyntaxKind.BooleanKeyword ||
    node.kind === ts.SyntaxKind.VoidKeyword ||
    node.kind === ts.SyntaxKind.UnknownKeyword ||
    node.kind === ts.SyntaxKind.AnyKeyword ||
    node.kind === ts.SyntaxKind.NeverKeyword ||
    node.kind === ts.SyntaxKind.NullKeyword ||
    node.kind === ts.SyntaxKind.UndefinedKeyword ||
    node.kind === ts.SyntaxKind.ObjectKeyword ||
    node.kind === ts.SyntaxKind.SymbolKeyword ||
    node.kind === ts.SyntaxKind.BigIntKeyword;
}

function nodeTypePrefix(type: NodeType): string {
  return shortNodeType(type).toLowerCase();
}

function shortNodeType(type: NodeType): string {
  return type.replace("NODE_TYPE_", "");
}

function shortEdgeType(type: EdgeType): string {
  return type.replace("EDGE_TYPE_", "");
}

function stableKey(value: string): string {
  return encodeURIComponent(value.replace(/\s+/g, " ").trim()).replace(/%/g, "_");
}

function timestampNow(): { seconds: number; nanos: number } {
  const millis = Date.now();
  return {
    seconds: Math.floor(millis / 1000),
    nanos: (millis % 1000) * 1_000_000,
  };
}

function countBy<T>(items: T[], keyFn: (item: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) {
    const key = keyFn(item);
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

function sanitizeNode(node: IRNode): IRNode {
  return {
    ...node,
    id: cleanString(node.id),
    name: cleanString(node.name),
    qualifiedName: cleanString(node.qualifiedName),
    properties: sanitizeProperties(node.properties),
  };
}

function sanitizeProperties(properties: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(properties)) {
    out[cleanString(key)] = cleanString(value);
  }
  return out;
}

function cleanString(value: string): string {
  return value.replace(/\u0000/g, "").replace(/[\uD800-\uDFFF]/g, "");
}

function formatDiagnostic(diagnostic: ts.Diagnostic): string {
  return ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n");
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.stack ?? err.message : String(err);
  console.error(message);
  process.exit(1);
});
