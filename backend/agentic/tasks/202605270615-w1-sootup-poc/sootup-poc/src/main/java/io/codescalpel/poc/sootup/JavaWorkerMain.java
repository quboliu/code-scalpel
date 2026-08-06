package io.codescalpel.poc.sootup;

import codescalpel.ir.v1.Analysis;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.google.protobuf.Timestamp;
import sootup.core.graph.StmtGraph;
import sootup.core.inputlocation.AnalysisInputLocation;
import sootup.core.jimple.basic.LValue;
import sootup.core.jimple.basic.Local;
import sootup.core.jimple.basic.Value;
import sootup.core.jimple.common.constant.Constant;
import sootup.core.jimple.common.constant.EnumConstant;
import sootup.core.jimple.common.constant.StringConstant;
import sootup.core.jimple.common.expr.AbstractInvokeExpr;
import sootup.core.jimple.common.ref.JFieldRef;
import sootup.core.jimple.common.ref.JInstanceFieldRef;
import sootup.core.jimple.common.stmt.JIfStmt;
import sootup.core.jimple.common.stmt.Stmt;
import sootup.core.jimple.javabytecode.stmt.JSwitchStmt;
import sootup.core.model.Body;
import sootup.core.model.SourceType;
import sootup.core.signatures.FieldSignature;
import sootup.core.signatures.MethodSignature;
import sootup.core.signatures.MethodSubSignature;
import sootup.core.types.ClassType;
import sootup.core.types.Type;
import sootup.java.bytecode.frontend.inputlocation.ArchiveBasedAnalysisInputLocation;
import sootup.java.bytecode.frontend.inputlocation.OTFCompileAnalysisInputLocation;
import sootup.java.bytecode.frontend.inputlocation.PathBasedAnalysisInputLocation;
import sootup.java.core.AnnotationUsage;
import sootup.java.core.JavaSootClass;
import sootup.java.core.JavaSootField;
import sootup.java.core.JavaSootMethod;
import sootup.java.core.views.JavaView;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public final class JavaWorkerMain {
    private static final String ANALYZER_VERSION = "sootup-worker-w1";
    private static final String SPRING_REQUEST_MAPPING = "org.springframework.web.bind.annotation.RequestMapping";
    private static final Map<String, String> SPRING_MAPPING_METHODS = Map.of(
            "org.springframework.web.bind.annotation.GetMapping", "GET",
            "org.springframework.web.bind.annotation.PostMapping", "POST",
            "org.springframework.web.bind.annotation.PutMapping", "PUT",
            "org.springframework.web.bind.annotation.DeleteMapping", "DELETE",
            "org.springframework.web.bind.annotation.PatchMapping", "PATCH"
    );
    private static final Set<Analysis.EdgeType> STRONG_NO_SELF_LOOP = Set.of(
            Analysis.EdgeType.EDGE_TYPE_CONTAINS,
            Analysis.EdgeType.EDGE_TYPE_DEFINES,
            Analysis.EdgeType.EDGE_TYPE_DECLARES,
            Analysis.EdgeType.EDGE_TYPE_IMPLEMENTS,
            Analysis.EdgeType.EDGE_TYPE_EXTENDS,
            Analysis.EdgeType.EDGE_TYPE_FIELD_OF_TYPE
    );
    private static final Set<Analysis.EdgeType> SOURCE_STRICT_ONE = Set.of(
            Analysis.EdgeType.EDGE_TYPE_ACCEPTS,
            Analysis.EdgeType.EDGE_TYPE_FIELD_OF_TYPE,
            Analysis.EdgeType.EDGE_TYPE_CFG_TRUE_BRANCH,
            Analysis.EdgeType.EDGE_TYPE_CFG_FALSE_BRANCH
    );

    private JavaWorkerMain() {
    }

    public static void main(String[] args) throws Exception {
        CliOptions options = CliOptions.parse(args);
        if (options.help) {
            usage();
            return;
        }
        if (options.source == null) {
            usage();
            System.exit(2);
        }

        Path source = options.source.toAbsolutePath().normalize();
        if (!Files.exists(source)) {
            System.err.println("Source path does not exist: " + source);
            System.exit(2);
        }

        long started = System.nanoTime();
        GraphEmitter emitter = new GraphEmitter(source);
        EmitResult result = emitter.analyze();
        result.durationMs = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
        Runtime runtime = Runtime.getRuntime();
        result.usedMemoryBytes = runtime.totalMemory() - runtime.freeMemory();

        if ("proto".equals(options.emit)) {
            result.toProto().writeTo(System.out);
            return;
        }

        ObjectMapper mapper = new ObjectMapper().enable(SerializationFeature.INDENT_OUTPUT);
        mapper.writeValue(System.out, result.toLegacyJson());
        System.out.println();
    }

    private static void usage() {
        System.err.println("Usage: java -jar sootup-worker.jar --source <path> [--emit proto|json]");
        System.err.println("       java -jar sootup-worker.jar <classpath-jar>   # legacy JSON mode");
    }

    private static final class CliOptions {
        private Path source;
        private String emit = "json";
        private boolean help;

        private static CliOptions parse(String[] args) {
            CliOptions options = new CliOptions();
            if (args.length == 1 && !args[0].startsWith("--")) {
                options.source = Paths.get(args[0]);
                options.emit = "json";
                return options;
            }
            for (int i = 0; i < args.length; i++) {
                switch (args[i]) {
                    case "--source":
                        if (i + 1 >= args.length) {
                            throw new IllegalArgumentException("--source requires a value");
                        }
                        options.source = Paths.get(args[++i]);
                        break;
                    case "--emit":
                        if (i + 1 >= args.length) {
                            throw new IllegalArgumentException("--emit requires a value");
                        }
                        options.emit = args[++i];
                        if (!"proto".equals(options.emit) && !"json".equals(options.emit)) {
                            throw new IllegalArgumentException("--emit must be proto or json");
                        }
                        break;
                    case "--help":
                    case "-h":
                        options.help = true;
                        break;
                    default:
                        throw new IllegalArgumentException("Unknown argument: " + args[i]);
                }
            }
            return options;
        }
    }

    private static final class GraphEmitter {
        private final Path source;
        private final EmitResult result = new EmitResult();
        private final Set<String> nodeKeys = new HashSet<>();
        private final Map<String, Integer> nodeIndexes = new HashMap<>();
        private final Set<String> edgeKeys = new HashSet<>();
        private final Set<String> strictOneKeys = new HashSet<>();
        private final Map<String, JavaSootClass> classesByName = new HashMap<>();
        private JavaView view;
        // 跟踪当前 class 的源码文件路径（推导自 FQN），让 addNode 自动给类/方法/字段/
        // 参数/常量/局部变量等都打上 Location.file_path。空字符串表示未在 class 上下文。
        private String currentFilePath = "";
        // 文件扩展名：bytecode 输入用 .class（匹配 source.zip 实际内容），source 输入
        // 用 .java（OTF 编译 source 时 tree 里就是 .java）。analyze() 时根据 inputLocation
        // 类型决定。
        private String fileExtension = ".class";

        private GraphEmitter(Path source) {
            this.source = source;
        }

        private EmitResult analyze() throws IOException {
            AnalysisInputLocation inputLocation = inputLocation(source);
            // OTF 编译 source 时 file tree 有 .java；其它 (Archive/Path bytecode) 都是 .class
            fileExtension = (inputLocation instanceof OTFCompileAnalysisInputLocation) ? ".java" : ".class";
            view = new JavaView(inputLocation);

            List<JavaSootClass> classes = view.getClasses()
                    .sorted(Comparator.comparing(cls -> cls.getType().getFullyQualifiedName()))
                    .collect(Collectors.toList());
            for (JavaSootClass cls : classes) {
                classesByName.put(cls.getType().getFullyQualifiedName(), cls);
            }

            result.totalFiles = countJavaFiles(source);
            for (JavaSootClass cls : classes) {
                emitClass(cls);
            }

            result.totalNodes = result.nodes.size();
            result.totalEdges = result.edges.size();
            result.java21Features = detectJava21Features();
            return result;
        }

        private void emitClass(JavaSootClass cls) {
            String classId = classId(cls.getType());
            String packageName = cls.getType().getPackageName().getName();
            String packageId = packageId(packageName);
            // 先 emit package（无 file），再设 currentFilePath，让 class + 内部成员都打上 file。
            currentFilePath = "";
            addNode(packageId, Analysis.NodeType.NODE_TYPE_PACKAGE,
                    emptyToDefault(packageName, "(default)"), emptyToDefault(packageName, "(default)"), Map.of());
            currentFilePath = classFilePath(cls.getType().getFullyQualifiedName(), fileExtension);
            addNode(classId, classNodeType(cls), cls.getType().getClassName(),
                    cls.getType().getFullyQualifiedName(), Map.of("java_kind", classKind(cls)));
            addEdge(packageId, classId, Analysis.EdgeType.EDGE_TYPE_CONTAINS, staticProps());
            List<String> classRoutePaths = springRequestMappingPaths(cls.getAnnotations());

            Optional<? extends ClassType> superclass = cls.getSuperclass();
            if (superclass.isPresent() && !cls.isEnum()) {
                ClassType target = superclass.get();
                addTypeNode(target);
                addEdge(classId, classId(target), Analysis.EdgeType.EDGE_TYPE_EXTENDS, staticProps());
            }

            for (ClassType iface : sortClassTypes(cls.getInterfaces())) {
                addTypeNode(iface, Analysis.NodeType.NODE_TYPE_INTERFACE);
                addEdge(classId, classId(iface),
                        cls.isInterface() ? Analysis.EdgeType.EDGE_TYPE_EXTENDS : Analysis.EdgeType.EDGE_TYPE_IMPLEMENTS,
                        staticProps());
            }

            List<JavaSootField> fields = new ArrayList<>(cls.getFields());
            fields.sort(Comparator.comparing(field -> field.getSignature().toString()));
            for (JavaSootField field : fields) {
                String fieldId = "field:" + field.getSignature();
                addNode(fieldId, Analysis.NodeType.NODE_TYPE_FIELD, field.getName(), field.getSignature().toString(),
                        Map.of("signature", field.getSignature().toString()));
                addEdge(classId, fieldId, Analysis.EdgeType.EDGE_TYPE_DEFINES, staticProps());
                emitFieldType(fieldId, field.getType());
            }

            List<JavaSootMethod> methods = new ArrayList<>(cls.getMethods());
            methods.sort(Comparator.comparing(method -> method.getSignature().toString()));
            for (JavaSootMethod method : methods) {
                emitMethod(cls, classId, method, classRoutePaths);
            }
        }

        private void emitMethod(JavaSootClass owner, String classId, JavaSootMethod method, List<String> classRoutePaths) {
            String methodId = methodId(method.getSignature());
            addNode(methodId, Analysis.NodeType.NODE_TYPE_METHOD, method.getName(), method.getSignature().toString(),
                    Map.of("signature", method.getSignature().toString()));
            addEdge(classId, methodId, Analysis.EdgeType.EDGE_TYPE_DEFINES, staticProps());
            emitMethodSignature(methodId, method);
            emitOverrideEdges(owner, method);
            emitSpringRouteEdges(classId, methodId, method, classRoutePaths);

            if (!method.hasBody() || method.isAbstract() || method.isNative()) {
                return;
            }

            Body body;
            try {
                body = method.getBody();
            } catch (RuntimeException ex) {
                result.bodyErrors++;
                result.errors.add(new ErrorRecord(methodId, ex.getClass().getSimpleName(), safeMessage(ex)));
                return;
            }

            StmtGraph<?> graph = body.getStmtGraph();
            List<Stmt> stmts = new ArrayList<>(body.getStmts());
            Map<Stmt, String> stmtIds = new HashMap<>();
            for (int i = 0; i < stmts.size(); i++) {
                Stmt stmt = stmts.get(i);
                String stmtId = methodId + ":stmt:" + i;
                stmtIds.put(stmt, stmtId);
                addNode(stmtId, Analysis.NodeType.NODE_TYPE_BASIC_BLOCK, "stmt_" + i, stmtId,
                        Map.of("jimple", stmt.toString()));
                addEdge(methodId, stmtId, Analysis.EdgeType.EDGE_TYPE_CONTAINS, staticProps());

                if (stmt.isInvokableStmt()) {
                    stmt.asInvokableStmt().getInvokeExpr().ifPresent(invoke -> emitCall(methodId, invoke));
                }
                emitDataFlow(methodId, stmtId, stmt);
            }

            for (Stmt stmt : stmts) {
                String sourceId = stmtIds.get(stmt);
                if (sourceId == null) {
                    continue;
                }
                emitCfgEdges(body, graph, stmt, sourceId, stmtIds);
            }
        }

        private void emitMethodSignature(String methodId, JavaSootMethod method) {
            emitMethodSignature(methodId, method.getParameterTypes(), method.getReturnType());
        }

        private void emitMethodSignature(String methodId, MethodSignature signature) {
            emitMethodSignature(methodId, signature.getSubSignature().getParameterTypes(), signature.getType());
        }

        private void emitMethodSignature(String methodId, List<Type> params, Type returnType) {
            for (int i = 0; i < params.size(); i++) {
                String paramId = methodId + ":param:" + i;
                addNode(paramId, Analysis.NodeType.NODE_TYPE_PARAMETER, "param_" + i, paramId,
                        Map.of("index", Integer.toString(i), "type", params.get(i).toString()));
                addEdge(methodId, paramId, Analysis.EdgeType.EDGE_TYPE_DEFINES, staticProps());
                String typeId = addTypeNode(params.get(i));
                addEdge(paramId, typeId, Analysis.EdgeType.EDGE_TYPE_ACCEPTS,
                        props("index", Integer.toString(i)));
            }

            if (returnType != null && !"void".equals(returnType.toString())) {
                String typeId = addTypeNode(returnType);
                String resultId = methodId + ":result:0";
                addNode(resultId, Analysis.NodeType.NODE_TYPE_RESULT, "result_0", resultId,
                        Map.of("index", "0", "type", returnType.toString()));
                addEdge(methodId, resultId, Analysis.EdgeType.EDGE_TYPE_DEFINES, staticProps());
                addEdge(methodId, typeId, Analysis.EdgeType.EDGE_TYPE_RETURNS, staticProps());
                addEdge(resultId, typeId, Analysis.EdgeType.EDGE_TYPE_RETURNS, props("index", "0"));
            }
        }

        private void emitFieldType(String fieldId, Type type) {
            if (type == null) {
                return;
            }
            String typeId = addTypeNode(type);
            addEdge(fieldId, typeId, Analysis.EdgeType.EDGE_TYPE_FIELD_OF_TYPE, staticProps());
        }

        private void emitOverrideEdges(JavaSootClass owner, JavaSootMethod method) {
            if (method.isPrivate() || method.isStatic() || "<init>".equals(method.getName())
                    || "<clinit>".equals(method.getName())) {
                return;
            }
            MethodSubSignature subSignature = method.getSubSignature();
            for (ClassType parent : collectSupertypes(owner)) {
                JavaSootClass parentClass = resolveClass(parent).orElse(null);
                if (parentClass == null) {
                    continue;
                }
                parentClass.getMethod(subSignature).ifPresent(parentMethod -> {
                    addNode(methodId(parentMethod.getSignature()), Analysis.NodeType.NODE_TYPE_METHOD,
                            parentMethod.getName(), parentMethod.getSignature().toString(),
                            Map.of("signature", parentMethod.getSignature().toString(),
                                    "external", Boolean.toString(!classesByName.containsKey(
                                            parentClass.getType().getFullyQualifiedName()))));
                    addEdge(methodId(method.getSignature()), methodId(parentMethod.getSignature()),
                            Analysis.EdgeType.EDGE_TYPE_OVERRIDES,
                            props("match", "sub_signature", "override_annotation",
                                    Boolean.toString(hasOverrideAnnotation(method))));
                });
            }
        }

        private List<ClassType> collectSupertypes(JavaSootClass owner) {
            List<ClassType> result = new ArrayList<>();
            Set<String> visited = new HashSet<>();
            List<ClassType> pending = new ArrayList<>();
            owner.getSuperclass().ifPresent(pending::add);
            pending.addAll(sortClassTypes(owner.getInterfaces()));
            for (int i = 0; i < pending.size(); i++) {
                ClassType current = pending.get(i);
                if (!visited.add(current.getFullyQualifiedName())) {
                    continue;
                }
                result.add(current);
                Optional<JavaSootClass> parentClass = resolveClass(current);
                if (parentClass.isEmpty()) {
                    continue;
                }
                parentClass.get().getSuperclass().ifPresent(pending::add);
                pending.addAll(sortClassTypes(parentClass.get().getInterfaces()));
            }
            return result;
        }

        private Optional<JavaSootClass> resolveClass(ClassType type) {
            JavaSootClass cached = classesByName.get(type.getFullyQualifiedName());
            if (cached != null) {
                return Optional.of(cached);
            }
            if (view == null) {
                return Optional.empty();
            }
            try {
                return view.getClass(type);
            } catch (RuntimeException ex) {
                return Optional.empty();
            }
        }

        private void emitCall(String sourceMethodId, AbstractInvokeExpr invoke) {
            MethodSignature signature = invoke.getMethodSignature();
            String targetMethodId = methodId(signature);
            ClassType owner = signature.getDeclClassType();
            addTypeNode(owner);
            addNode(targetMethodId, Analysis.NodeType.NODE_TYPE_METHOD, signature.getName(), signature.toString(),
                    Map.of("signature", signature.toString(), "external", "true"));
            emitMethodSignature(targetMethodId, signature);
            addEdge(sourceMethodId, targetMethodId, Analysis.EdgeType.EDGE_TYPE_CALLS, staticProps());
        }

        private void emitDataFlow(String methodId, String stmtId, Stmt stmt) {
            Optional<LValue> def = stmt.getDef();
            def.ifPresent(value -> emitValueDataFlow(methodId, stmtId, value, true, new HashSet<>()));
            stmt.getUses().forEach(value -> emitValueDataFlow(methodId, stmtId, value, false, new HashSet<>()));
            if (stmt.containsFieldRef()) {
                JFieldRef fieldRef = stmt.getFieldRef();
                boolean isDef = def.isPresent() && def.get().equals(fieldRef);
                emitValueDataFlow(methodId, stmtId, fieldRef, isDef, new HashSet<>());
            }
        }

        private void emitValueDataFlow(String methodId, String stmtId, Value value, boolean isWrite, Set<String> seen) {
            if (value == null) {
                return;
            }
            String seenKey = value.getClass().getName() + "\u0000" + value;
            if (!seen.add(seenKey)) {
                return;
            }

            if (value instanceof JFieldRef) {
                JFieldRef fieldRef = (JFieldRef) value;
                String fieldId = ensureFieldNode(fieldRef.getFieldSignature());
                addEdge(methodId, fieldId,
                        isWrite ? Analysis.EdgeType.EDGE_TYPE_WRITES : Analysis.EdgeType.EDGE_TYPE_READS,
                        staticProps());
                if (fieldRef instanceof JInstanceFieldRef) {
                    emitValueDataFlow(methodId, stmtId, ((JInstanceFieldRef) fieldRef).getBase(), false, seen);
                }
            } else if (value instanceof Local) {
                Local local = (Local) value;
                String localId = ensureLocalNode(methodId, local);
                addEdge(methodId, localId,
                        isWrite ? Analysis.EdgeType.EDGE_TYPE_WRITES : Analysis.EdgeType.EDGE_TYPE_READS,
                        staticProps());
                String accessId = ensureLocalAccessNode(stmtId, local, localId, isWrite);
                addEdge(methodId, accessId,
                        isWrite ? Analysis.EdgeType.EDGE_TYPE_WRITES : Analysis.EdgeType.EDGE_TYPE_READS,
                        props("granularity", "access"));
            } else if (!isWrite && value instanceof Constant) {
                String constantId = ensureConstantNode(stmtId, (Constant) value);
                addEdge(methodId, constantId, Analysis.EdgeType.EDGE_TYPE_READS, staticProps());
            }

            value.getUses().forEach(nested -> emitValueDataFlow(methodId, stmtId, nested, false, seen));
        }

        private String ensureFieldNode(FieldSignature signature) {
            String fieldId = "field:" + signature;
            addTypeNode(signature.getDeclClassType());
            addNode(fieldId, Analysis.NodeType.NODE_TYPE_FIELD, signature.getName(), signature.toString(),
                    Map.of("signature", signature.toString(), "external", "true"));
            addEdge(classId(signature.getDeclClassType()), fieldId, Analysis.EdgeType.EDGE_TYPE_DEFINES, staticProps());
            emitFieldType(fieldId, signature.getType());
            return fieldId;
        }

        private String ensureLocalNode(String methodId, Local local) {
            String localId = methodId + ":local:" + local.getName();
            addNode(localId, Analysis.NodeType.NODE_TYPE_VARIABLE, local.getName(), localId,
                    Map.of("scope", "local", "type", local.getType().toString()));
            return localId;
        }

        private String ensureLocalAccessNode(String stmtId, Local local, String symbolId, boolean isWrite) {
            String accessId = stmtId + ":localref:" + (isWrite ? "def:" : "use:") + local.getName();
            addNode(accessId, Analysis.NodeType.NODE_TYPE_VARIABLE, local.getName(), accessId,
                    Map.of("scope", "local_access",
                            "symbol_id", symbolId,
                            "access", isWrite ? "write" : "read",
                            "type", local.getType().toString()));
            return accessId;
        }

        private String ensureConstantNode(String stmtId, Constant constant) {
            String value = constant.toString();
            String constantId = stmtId + ":const:" + constant.getClass().getSimpleName() + ":"
                    + Integer.toHexString(value.hashCode());
            addNode(constantId, Analysis.NodeType.NODE_TYPE_CONSTANT, value, constantId,
                    Map.of("constant_kind", constant.getClass().getSimpleName(),
                            "type", constant.getType().toString(),
                            "value", value));
            return constantId;
        }

        private void emitCfgEdges(Body body, StmtGraph<?> graph, Stmt stmt, String sourceId, Map<Stmt, String> stmtIds) {
            if (stmt instanceof JIfStmt) {
                JIfStmt ifStmt = (JIfStmt) stmt;
                List<Stmt> targets = ifStmt.getTargetStmts(body);
                addBranchTarget(sourceId, targets, JIfStmt.TRUE_BRANCH_IDX, stmtIds,
                        Analysis.EdgeType.EDGE_TYPE_CFG_TRUE_BRANCH);
                addBranchTarget(sourceId, targets, JIfStmt.FALSE_BRANCH_IDX, stmtIds,
                        Analysis.EdgeType.EDGE_TYPE_CFG_FALSE_BRANCH);
            } else if (stmt instanceof JSwitchStmt) {
                emitSwitchCfgEdges(body, (JSwitchStmt) stmt, sourceId, stmtIds);
            } else {
                for (Stmt successor : graph.successors(stmt)) {
                    String targetId = stmtIds.get(successor);
                    if (targetId != null) {
                        addEdge(sourceId, targetId, Analysis.EdgeType.EDGE_TYPE_CFG_NEXT, staticProps());
                    }
                }
            }

            for (Stmt successor : graph.exceptionalSuccessors(stmt).values()) {
                String targetId = stmtIds.get(successor);
                if (targetId != null) {
                    addEdge(sourceId, targetId, Analysis.EdgeType.EDGE_TYPE_CFG_NEXT,
                            props("exceptional", "true"));
                }
            }
        }

        private void emitSwitchCfgEdges(Body body, JSwitchStmt switchStmt, String sourceId, Map<Stmt, String> stmtIds) {
            Optional<Stmt> defaultTarget = switchStmt.getDefaultTarget(body);
            List<Stmt> targets = switchStmt.getTargetStmts(body);
            for (int i = 0; i < targets.size(); i++) {
                Stmt target = targets.get(i);
                String targetId = stmtIds.get(target);
                if (targetId == null) {
                    continue;
                }
                if (defaultTarget.isPresent() && defaultTarget.get().equals(target)) {
                    addEdge(sourceId, targetId, Analysis.EdgeType.EDGE_TYPE_CFG_FALSE_BRANCH,
                            props("branch", "default"));
                    continue;
                }
                Map<String, String> properties = i < switchStmt.getValueCount()
                        ? props("case_value", Integer.toString(switchStmt.getValue(i)))
                        : props("branch", "case");
                addEdge(sourceId, targetId, Analysis.EdgeType.EDGE_TYPE_CFG_TRUE_BRANCH, properties);
            }
        }

        private void addBranchTarget(String sourceId, List<Stmt> targets, int index, Map<Stmt, String> stmtIds,
                                     Analysis.EdgeType edgeType) {
            if (index < 0 || index >= targets.size()) {
                return;
            }
            String targetId = stmtIds.get(targets.get(index));
            if (targetId != null) {
                addEdge(sourceId, targetId, edgeType, staticProps());
            }
        }

        private static Map<String, String> staticProps(String... extras) {
            Map<String, String> values = new LinkedHashMap<>();
            values.put("provenance", "static");
            values.put("analyzer", "sootup");
            for (int i = 0; i + 1 < extras.length; i += 2) {
                values.put(extras[i], extras[i + 1]);
            }
            return values;
        }

        // 从 FQN 推导源码文件路径，匹配 Maven 标准目录约定。extension 由 analyze() 时
        // 根据 inputLocation 类型决定：
        //   - bytecode (.class)：javac 给每个内部类编译独立 .class（Foo$Bar.class），
        //     保留 $Inner 后缀让 file path 跟 source.zip 里的实际文件 1:1 对应
        //   - source (.java)：内部类在外层 .java 里定义，剥掉 $Inner 后缀
        //
        //   .java 模式：
        //     org.springframework.core.Foo            → org/springframework/core/Foo.java
        //     org.springframework.core.Foo$Bar        → org/springframework/core/Foo.java（同外层）
        //   .class 模式：
        //     org.springframework.core.Foo            → org/springframework/core/Foo.class
        //     org.springframework.core.Foo$Bar        → org/springframework/core/Foo$Bar.class（独立）
        private static String classFilePath(String fqn, String extension) {
            if (fqn == null || fqn.isEmpty()) {
                return "";
            }
            String resolved;
            if (".class".equals(extension)) {
                resolved = fqn;
            } else {
                int dollar = fqn.indexOf('$');
                resolved = dollar >= 0 ? fqn.substring(0, dollar) : fqn;
            }
            return resolved.replace('.', '/') + extension;
        }

        private static Map<String, String> props(String... extras) {
            return staticProps(extras);
        }

        private void emitSpringRouteEdges(String classId, String methodId, JavaSootMethod method,
                                          List<String> classRoutePaths) {
            for (AnnotationUsage annotation : method.getAnnotations()) {
                String annotationName = annotationName(annotation);
                List<String> methods = springRouteMethods(annotationName, annotation);
                if (methods.isEmpty()) {
                    continue;
                }
                List<String> methodPaths = springRoutePaths(annotation.getValues());
                for (String classPath : classRoutePaths) {
                    for (String methodPath : methodPaths) {
                        String routePath = joinRoutePaths(classPath, methodPath);
                        for (String routeMethod : methods) {
                            addEdge(classId, methodId, Analysis.EdgeType.EDGE_TYPE_REFERENCES,
                                    props("cpg_inferred", "spring.route",
                                            "route_method", routeMethod,
                                            "route_path", routePath));
                        }
                    }
                }
            }
        }

        private static List<String> springRequestMappingPaths(Iterable<AnnotationUsage> annotations) {
            for (AnnotationUsage annotation : annotations) {
                if (SPRING_REQUEST_MAPPING.equals(annotationName(annotation))) {
                    return springRoutePaths(annotation.getValues());
                }
            }
            return List.of("");
        }

        private static List<String> springRouteMethods(String annotationName, AnnotationUsage annotation) {
            String directMethod = SPRING_MAPPING_METHODS.get(annotationName);
            if (directMethod != null) {
                return List.of(directMethod);
            }
            if (!SPRING_REQUEST_MAPPING.equals(annotationName)) {
                return List.of();
            }
            List<String> methods = annotationValueStrings(annotation.getValues().get("method"));
            return methods.isEmpty() ? List.of("ANY") : methods;
        }

        private static List<String> springRoutePaths(Map<String, Object> values) {
            LinkedHashSet<String> paths = new LinkedHashSet<>();
            paths.addAll(annotationValueStrings(values.get("path")));
            paths.addAll(annotationValueStrings(values.get("value")));
            if (paths.isEmpty()) {
                return List.of("");
            }
            return new ArrayList<>(paths);
        }

        private static List<String> annotationValueStrings(Object value) {
            if (value == null) {
                return List.of();
            }
            List<String> values = new ArrayList<>();
            collectAnnotationValueStrings(value, values);
            return values.stream()
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .distinct()
                    .collect(Collectors.toList());
        }

        private static void collectAnnotationValueStrings(Object value, List<String> values) {
            if (value == null) {
                return;
            }
            if (value instanceof Iterable<?>) {
                for (Object item : (Iterable<?>) value) {
                    collectAnnotationValueStrings(item, values);
                }
                return;
            }
            if (value instanceof StringConstant) {
                values.add(((StringConstant) value).getValue());
                return;
            }
            if (value instanceof EnumConstant) {
                values.add(((EnumConstant) value).getValue());
                return;
            }
            if (value instanceof String) {
                values.add(stripQuotes((String) value));
                return;
            }
            values.add(stripQuotes(value.toString()));
        }

        private static String annotationName(AnnotationUsage annotation) {
            return annotation.getAnnotation().getFullyQualifiedName();
        }

        private static String stripQuotes(String value) {
            if (value.length() >= 2 && value.startsWith("\"") && value.endsWith("\"")) {
                return value.substring(1, value.length() - 1);
            }
            return value;
        }

        private static String joinRoutePaths(String classPath, String methodPath) {
            String left = normalizeRoutePath(classPath);
            String right = normalizeRoutePath(methodPath);
            if (left.isEmpty()) {
                return right.isEmpty() ? "/" : right;
            }
            if ("/".equals(left)) {
                return right.isEmpty() ? "/" : right;
            }
            if (right.isEmpty()) {
                return left;
            }
            if ("/".equals(right)) {
                return trimTrailingSlash(left) + "/";
            }
            return trimTrailingSlash(left) + "/" + trimLeadingSlash(right);
        }

        private static String normalizeRoutePath(String path) {
            if (path == null) {
                return "";
            }
            String value = stripQuotes(path.trim());
            if (value.isEmpty()) {
                return "";
            }
            return value.startsWith("/") ? value : "/" + value;
        }

        private static String trimTrailingSlash(String value) {
            int end = value.length();
            while (end > 1 && value.charAt(end - 1) == '/') {
                end--;
            }
            return value.substring(0, end);
        }

        private static String trimLeadingSlash(String value) {
            int start = 0;
            while (start < value.length() && value.charAt(start) == '/') {
                start++;
            }
            return value.substring(start);
        }

        private String addTypeNode(Type type) {
            if (type instanceof ClassType) {
                ClassType classType = (ClassType) type;
                return addTypeNode(classType);
            }
            String typeName = type.toString();
            String id = "type:" + typeName;
            addNode(id, Analysis.NodeType.NODE_TYPE_NAMED_TYPE, typeName, typeName, Map.of("external", "true"));
            return id;
        }

        private String addTypeNode(ClassType type) {
            return addTypeNode(type, null);
        }

        private String addTypeNode(ClassType type, Analysis.NodeType fallbackType) {
            String id = classId(type);
            JavaSootClass known = classesByName.get(type.getFullyQualifiedName());
            Analysis.NodeType nodeType = known == null
                    ? (fallbackType == null ? Analysis.NodeType.NODE_TYPE_CLASS : fallbackType)
                    : classNodeType(known);
            addNode(id, nodeType, type.getClassName(), type.getFullyQualifiedName(),
                    known == null ? Map.of("external", "true") : Map.of("java_kind", classKind(known)));
            return id;
        }

        private void addNode(String id, Analysis.NodeType type, String name, String qualifiedName,
                             Map<String, String> properties) {
            id = sanitizeProtoString(id);
            name = sanitizeProtoString(name);
            qualifiedName = sanitizeProtoString(qualifiedName);
            properties = sanitizeProtoMap(properties);
            Analysis.Node.Builder builder = Analysis.Node.newBuilder()
                        .setId(id)
                        .setType(type)
                        .setName(name)
                        .setQualifiedName(qualifiedName)
                        .putAllProperties(properties);
            // 给 class 上下文内的所有节点打上 Location.file_path，让前端 "Graph files only"
            // filter 能匹配上 file tree（filter 走 file 属性 + suffix 匹配）。
            //
            // 跳过 setLocation 的情况：
            //   - currentFilePath 为空（package / pre-class 上下文）
            //   - NODE_TYPE_PACKAGE 自身（package 节点不属于任何 .java 文件）
            //   - external=true 节点（如 java.lang.Object / boolean / String 这些不是
            //     用户源码的类型；用 outer class 的 file 会误导 file filter）
            boolean isExternal = "true".equals(properties.get("external"));
            if (!currentFilePath.isEmpty()
                    && type != Analysis.NodeType.NODE_TYPE_PACKAGE
                    && !isExternal) {
                builder.setLocation(Analysis.Location.newBuilder().setFilePath(currentFilePath).build());
            }
            Analysis.Node node = builder.build();
            if (nodeKeys.add(id)) {
                nodeIndexes.put(id, result.nodes.size());
                result.nodes.add(node);
                result.nodesByType.merge(type.name(), 1L, Long::sum);
                return;
            }

            Integer index = nodeIndexes.get(id);
            if (index == null) {
                return;
            }
            Analysis.Node existing = result.nodes.get(index);
            if (shouldUpgradeNodeType(existing, type)) {
                Analysis.Node upgraded = existing.toBuilder()
                        .setType(type)
                        .putAllProperties(properties)
                        .build();
                result.nodes.set(index, upgraded);
                result.nodesByType.merge(existing.getType().name(), -1L, Long::sum);
                result.nodesByType.merge(type.name(), 1L, Long::sum);
            }
        }

        private static boolean shouldUpgradeNodeType(Analysis.Node existing, Analysis.NodeType requested) {
            return existing.getType() == Analysis.NodeType.NODE_TYPE_CLASS
                    && requested == Analysis.NodeType.NODE_TYPE_INTERFACE
                    && "true".equals(existing.getPropertiesOrDefault("external", ""));
        }

        private void addEdge(String source, String target, Analysis.EdgeType type, Map<String, String> properties) {
            source = sanitizeProtoString(source);
            target = sanitizeProtoString(target);
            properties = sanitizeProtoMap(properties);
            if (source.equals(target) && STRONG_NO_SELF_LOOP.contains(type)) {
                result.droppedSelfLoops++;
                return;
            }
            if (SOURCE_STRICT_ONE.contains(type)) {
                String strictKey = type.name() + "\u0000" + source;
                if (!strictOneKeys.add(strictKey)) {
                    result.droppedStrictOne++;
                    return;
                }
            }
            String key = type.name() + "\u0000" + source + "\u0000" + target;
            if (properties.containsKey("route_path")) {
                key += "\u0000route\u0000"
                        + properties.getOrDefault("route_method", "")
                        + "\u0000"
                        + properties.getOrDefault("route_path", "");
            }
            if (edgeKeys.add(key)) {
                result.edges.add(Analysis.Edge.newBuilder()
                        .setSourceId(source)
                        .setTargetId(target)
                        .setType(type)
                        .putAllProperties(properties)
                        .build());
                result.edgesByType.merge(type.name(), 1L, Long::sum);
            }
        }

        private static Map<String, String> sanitizeProtoMap(Map<String, String> values) {
            if (values.isEmpty()) {
                return values;
            }
            Map<String, String> sanitized = new LinkedHashMap<>();
            for (Map.Entry<String, String> entry : values.entrySet()) {
                sanitized.put(sanitizeProtoString(entry.getKey()), sanitizeProtoString(entry.getValue()));
            }
            return sanitized;
        }

        private static String sanitizeProtoString(String value) {
            if (value == null || value.isEmpty()) {
                return "";
            }
            StringBuilder builder = null;
            for (int i = 0; i < value.length(); i++) {
                char ch = value.charAt(i);
                if (Character.isHighSurrogate(ch)) {
                    if (i + 1 < value.length() && Character.isLowSurrogate(value.charAt(i + 1))) {
                        if (builder != null) {
                            builder.append(ch).append(value.charAt(i + 1));
                        }
                        i++;
                        continue;
                    }
                    if (builder == null) {
                        builder = new StringBuilder(value.length());
                        builder.append(value, 0, i);
                    }
                    builder.append('?');
                    continue;
                }
                if (Character.isLowSurrogate(ch)) {
                    if (builder == null) {
                        builder = new StringBuilder(value.length());
                        builder.append(value, 0, i);
                    }
                    builder.append('?');
                    continue;
                }
                if (builder != null) {
                    builder.append(ch);
                }
            }
            return builder == null ? value : builder.toString();
        }

        private Map<String, String> detectJava21Features() {
            Map<String, String> features = new LinkedHashMap<>();
            features.put("lambda", detectLambda());
            features.put("record", detectRecord());
            features.put("sealed_class", detectSealed());
            features.put("virtual_thread", detectVirtualThread());
            return features;
        }

        private String detectLambda() {
            boolean classLoaded = hasNode("class:pocfixtures.LambdaSample");
            boolean syntheticMethod = hasNodeContaining("method:<pocfixtures.LambdaSample:", " lambda$");
            boolean calls = hasCallFrom("method:<pocfixtures.LambdaSample:");
            if (classLoaded && syntheticMethod && calls) {
                return "supported";
            }
            return classLoaded ? "partial" : "unsupported";
        }

        private String detectRecord() {
            boolean pointLoaded = hasNode("class:pocfixtures.RecordSample$Point");
            boolean extendsRecord = hasEdge("class:pocfixtures.RecordSample$Point", "class:java.lang.Record",
                    Analysis.EdgeType.EDGE_TYPE_EXTENDS);
            boolean hasAccessors = hasNodeContaining("method:<pocfixtures.RecordSample$Point:", " int x()")
                    && hasNodeContaining("method:<pocfixtures.RecordSample$Point:", " int y()");
            boolean hasFields = hasNodeContaining("field:<pocfixtures.RecordSample$Point:", " int x>")
                    && hasNodeContaining("field:<pocfixtures.RecordSample$Point:", " int y>");
            if (pointLoaded && extendsRecord && hasAccessors && hasFields) {
                return "supported";
            }
            return pointLoaded ? "partial" : "unsupported";
        }

        private String detectSealed() {
            boolean shapeLoaded = hasNode("class:pocfixtures.SealedSample$Shape");
            boolean circleImplements = hasEdge("class:pocfixtures.SealedSample$Circle",
                    "class:pocfixtures.SealedSample$Shape", Analysis.EdgeType.EDGE_TYPE_IMPLEMENTS);
            boolean squareImplements = hasEdge("class:pocfixtures.SealedSample$Square",
                    "class:pocfixtures.SealedSample$Shape", Analysis.EdgeType.EDGE_TYPE_IMPLEMENTS);
            if (shapeLoaded && circleImplements && squareImplements) {
                return "partial";
            }
            return shapeLoaded ? "partial" : "unsupported";
        }

        private String detectVirtualThread() {
            boolean classLoaded = hasNode("class:pocfixtures.VirtualThreadSample");
            boolean callsVirtualThreadApi = hasCallTargetContaining("java.lang.Thread: java.lang.Thread$Builder$OfVirtual ofVirtual()")
                    || hasCallTargetContaining("java.lang.Thread$Builder$OfVirtual: java.lang.Thread start(");
            if (classLoaded && callsVirtualThreadApi) {
                return "supported";
            }
            return classLoaded ? "partial" : "unsupported";
        }

        private boolean hasNode(String id) {
            return nodeKeys.contains(id);
        }

        private boolean hasNodeContaining(String prefix, String fragment) {
            for (String id : nodeKeys) {
                if (id.startsWith(prefix) && id.contains(fragment)) {
                    return true;
                }
            }
            return false;
        }

        private boolean hasEdge(String source, String target, Analysis.EdgeType type) {
            return edgeKeys.contains(type.name() + "\u0000" + source + "\u0000" + target);
        }

        private boolean hasCallFrom(String sourcePrefix) {
            for (Analysis.Edge edge : result.edges) {
                if (edge.getType() == Analysis.EdgeType.EDGE_TYPE_CALLS && edge.getSourceId().startsWith(sourcePrefix)) {
                    return true;
                }
            }
            return false;
        }

        private boolean hasCallTargetContaining(String fragment) {
            for (Analysis.Edge edge : result.edges) {
                if (edge.getType() == Analysis.EdgeType.EDGE_TYPE_CALLS && edge.getTargetId().contains(fragment)) {
                    return true;
                }
            }
            return false;
        }

        private static AnalysisInputLocation inputLocation(Path input) throws IOException {
            if (Files.isRegularFile(input) && isArchive(input)) {
                return new ArchiveBasedAnalysisInputLocation(input, SourceType.Application);
            }
            if (Files.isDirectory(input)) {
                // 优先：dir 内含单个或多个 .jar，直接走 ArchiveBased（最稳，无需 classpath 解析）。
                Optional<Path> bareJar = findBareJar(input);
                if (bareJar.isPresent()) {
                    return new ArchiveBasedAnalysisInputLocation(bareJar.get(), SourceType.Application);
                }
                Optional<Path> bytecodeRoot = findBytecodeRoot(input);
                if (bytecodeRoot.isPresent()) {
                    return PathBasedAnalysisInputLocation.create(bytecodeRoot.get(), SourceType.Application);
                }
                List<Path> javaFiles = javaFiles(input);
                if (!javaFiles.isEmpty()) {
                    return new OTFCompileAnalysisInputLocation(javaFiles);
                }
            }
            return PathBasedAnalysisInputLocation.create(input, SourceType.Application);
        }

        // 在 dir 根目录搜单个 .jar / .war / .ear；常见场景：Maven Central 下载的 bytecode
        // artifact 打包成 zip（zip 解开后是一个 jar）。比 OTF 编译 source 更稳健。
        private static Optional<Path> findBareJar(Path root) throws IOException {
            try (Stream<Path> stream = Files.list(root)) {
                List<Path> jars = stream
                        .filter(path -> Files.isRegularFile(path) && isArchive(path))
                        .sorted()
                        .collect(Collectors.toList());
                if (jars.size() == 1) {
                    return Optional.of(jars.get(0));
                }
                return Optional.empty();
            }
        }

        private static Optional<Path> findBytecodeRoot(Path input) throws IOException {
            for (String candidate : List.of("target/classes", "build/classes/java/main", "out/production/classes")) {
                Path root = input.resolve(candidate);
                if (Files.isDirectory(root) && containsExtension(root, ".class")) {
                    return Optional.of(root);
                }
            }
            if (containsExtension(input, ".class")) {
                return Optional.of(input);
            }
            return Optional.empty();
        }

        private static boolean containsExtension(Path root, String extension) throws IOException {
            try (Stream<Path> stream = Files.walk(root)) {
                return stream.anyMatch(path -> Files.isRegularFile(path)
                        && path.getFileName().toString().endsWith(extension));
            }
        }

        private static List<Path> javaFiles(Path root) throws IOException {
            try (Stream<Path> stream = Files.walk(root)) {
                return stream.filter(path -> Files.isRegularFile(path)
                                && path.getFileName().toString().endsWith(".java")
                                && !isExcludedSourcePath(path))
                        .sorted()
                        .collect(Collectors.toList());
            }
        }

        // 过滤非主干源码：test / jmh / examples / benchmarks 等通常依赖未在 classpath
        // 的外部库（JMH / JUnit / Mockito），OTF 编译会失败。生产分析只看 src/main/java。
        // 这里用 path-substring 做粗粒度过滤，对常见 Maven / Gradle 布局有效。
        private static boolean isExcludedSourcePath(Path path) {
            String s = path.toString().replace('\\', '/');
            return s.contains("/src/test/")
                    || s.contains("/src/jmh/")
                    || s.contains("/src/it/")
                    || s.contains("/src/example/")
                    || s.contains("/src/examples/")
                    || s.contains("/src/benchmark/")
                    || s.contains("/src/benchmarks/")
                    || s.contains("/target/generated-sources/")
                    || s.contains("/build/generated/");
        }

        private static long countJavaFiles(Path root) throws IOException {
            if (Files.isRegularFile(root)) {
                return root.getFileName().toString().endsWith(".java") ? 1 : 0;
            }
            if (!Files.isDirectory(root)) {
                return 0;
            }
            try (Stream<Path> stream = Files.walk(root)) {
                return stream.filter(path -> Files.isRegularFile(path) && path.getFileName().toString().endsWith(".java"))
                        .count();
            }
        }

        private static boolean isArchive(Path input) {
            String name = input.getFileName().toString().toLowerCase();
            return name.endsWith(".jar") || name.endsWith(".war");
        }

        private static boolean hasOverrideAnnotation(JavaSootMethod method) {
            for (AnnotationUsage annotation : method.getAnnotations()) {
                if ("java.lang.Override".equals(annotation.getAnnotation().getFullyQualifiedName())) {
                    return true;
                }
            }
            return false;
        }

        private static Analysis.NodeType classNodeType(JavaSootClass cls) {
            if (cls.isInterface() || cls.isAnnotation()) {
                return Analysis.NodeType.NODE_TYPE_INTERFACE;
            }
            if (cls.isEnum()) {
                return Analysis.NodeType.NODE_TYPE_ENUM;
            }
            return Analysis.NodeType.NODE_TYPE_CLASS;
        }

        private static String classKind(JavaSootClass cls) {
            if (cls.isAnnotation()) {
                return "annotation";
            }
            if (cls.isInterface()) {
                return "interface";
            }
            if (cls.isEnum()) {
                return "enum";
            }
            return "class";
        }

        private static List<ClassType> sortClassTypes(Set<? extends ClassType> types) {
            List<ClassType> result = new ArrayList<>(types);
            result.sort(Comparator.comparing(ClassType::getFullyQualifiedName));
            return result;
        }

        private static String packageId(String packageName) {
            return "package:" + emptyToDefault(packageName, "(default)");
        }

        private static String classId(ClassType type) {
            return "class:" + type.getFullyQualifiedName();
        }

        private static String methodId(MethodSignature signature) {
            return "method:" + signature;
        }

        private static String emptyToDefault(String value, String fallback) {
            return value == null || value.isEmpty() ? fallback : value;
        }

        private static String safeMessage(Throwable throwable) {
            return throwable.getMessage() == null ? "" : throwable.getMessage();
        }
    }

    private static final class EmitResult {
        private final List<Analysis.Node> nodes = new ArrayList<>();
        private final List<Analysis.Edge> edges = new ArrayList<>();
        private final List<ErrorRecord> errors = new ArrayList<>();
        private final Map<String, Long> nodesByType = new LinkedHashMap<>();
        private final Map<String, Long> edgesByType = new LinkedHashMap<>();
        private Map<String, String> java21Features = new LinkedHashMap<>();
        private long totalFiles;
        private long totalNodes;
        private long totalEdges;
        private long durationMs;
        private long usedMemoryBytes;
        private int bodyErrors;
        private int droppedSelfLoops;
        private int droppedStrictOne;

        private Analysis.AnalysisResult toProto() {
            Instant now = Instant.now();
            Analysis.AnalysisMetrics metrics = Analysis.AnalysisMetrics.newBuilder()
                    .setTotalFiles(totalFiles)
                    .setTotalNodes(totalNodes)
                    .setTotalEdges(totalEdges)
                    .setDurationMs(durationMs)
                    .putAllNodesByType(nodesByType)
                    .putAllEdgesByType(edgesByType)
                    .build();
            return Analysis.AnalysisResult.newBuilder()
                    .setLanguage("java")
                    .setAnalyzerVersion(ANALYZER_VERSION)
                    .setAnalyzedAt(Timestamp.newBuilder()
                            .setSeconds(now.getEpochSecond())
                            .setNanos(now.getNano())
                            .build())
                    .addAllNodes(nodes)
                    .addAllEdges(edges)
                    .setMetrics(metrics)
                    .build();
        }

        private LegacyResult toLegacyJson() {
            LegacyResult legacy = new LegacyResult();
            for (Analysis.Node node : nodes) {
                legacy.nodes.add(new LegacyNode(node.getId(), node.getType().name(), node.getName()));
            }
            for (Analysis.Edge edge : edges) {
                legacy.edges.add(new LegacyEdge(edge.getSourceId(), edge.getTargetId(), edge.getType().name()));
            }
            legacy.stats.total_nodes = Math.toIntExact(Math.min(totalNodes, Integer.MAX_VALUE));
            legacy.stats.total_edges = Math.toIntExact(Math.min(totalEdges, Integer.MAX_VALUE));
            for (Map.Entry<String, Long> entry : edgesByType.entrySet()) {
                legacy.stats.edges_by_type.put(entry.getKey(),
                        Math.toIntExact(Math.min(entry.getValue(), Integer.MAX_VALUE)));
            }
            legacy.stats.elapsed_ms = durationMs;
            legacy.stats.used_memory_bytes = usedMemoryBytes;
            legacy.stats.body_errors = bodyErrors;
            legacy.stats.dropped_self_loops = droppedSelfLoops;
            legacy.stats.dropped_strict_one = droppedStrictOne;
            legacy.stats.java21_features = java21Features;
            legacy.errors.addAll(errors);
            return legacy;
        }
    }

    public static final class LegacyResult {
        public final List<LegacyNode> nodes = new ArrayList<>();
        public final List<LegacyEdge> edges = new ArrayList<>();
        public final LegacyStats stats = new LegacyStats();
        public final List<ErrorRecord> errors = new ArrayList<>();
    }

    public static final class LegacyNode {
        public final String id;
        public final String type;
        public final String name;

        private LegacyNode(String id, String type, String name) {
            this.id = id;
            this.type = type;
            this.name = name;
        }
    }

    public static final class LegacyEdge {
        public final String source_id;
        public final String target_id;
        public final String type;

        private LegacyEdge(String sourceId, String targetId, String type) {
            this.source_id = sourceId;
            this.target_id = targetId;
            this.type = type;
        }
    }

    public static final class LegacyStats {
        public int total_nodes;
        public int total_edges;
        public final Map<String, Integer> edges_by_type = new LinkedHashMap<>();
        public long elapsed_ms;
        public long used_memory_bytes;
        public int body_errors;
        public int dropped_self_loops;
        public int dropped_strict_one;
        public Map<String, String> java21_features = new LinkedHashMap<>();
    }

    public static final class ErrorRecord {
        public final String context;
        public final String type;
        public final String message;

        private ErrorRecord(String context, String type, String message) {
            this.context = context;
            this.type = type;
            this.message = message;
        }
    }
}
