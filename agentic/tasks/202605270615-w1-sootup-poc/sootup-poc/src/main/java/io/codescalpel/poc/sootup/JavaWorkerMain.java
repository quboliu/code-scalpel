package io.codescalpel.poc.sootup;

import codescalpel.ir.v1.Analysis;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.google.protobuf.Timestamp;
import sootup.core.graph.StmtGraph;
import sootup.core.inputlocation.AnalysisInputLocation;
import sootup.core.jimple.common.expr.AbstractInvokeExpr;
import sootup.core.jimple.common.stmt.JIfStmt;
import sootup.core.jimple.common.stmt.Stmt;
import sootup.core.jimple.javabytecode.stmt.JSwitchStmt;
import sootup.core.model.Body;
import sootup.core.model.SourceType;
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
        private final Set<String> edgeKeys = new HashSet<>();
        private final Set<String> strictOneKeys = new HashSet<>();
        private final Map<String, JavaSootClass> classesByName = new HashMap<>();

        private GraphEmitter(Path source) {
            this.source = source;
        }

        private EmitResult analyze() throws IOException {
            AnalysisInputLocation inputLocation = inputLocation(source);
            JavaView view = new JavaView(inputLocation);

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
            addNode(packageId, Analysis.NodeType.NODE_TYPE_PACKAGE,
                    emptyToDefault(packageName, "(default)"), emptyToDefault(packageName, "(default)"), Map.of());
            addNode(classId, classNodeType(cls), cls.getType().getClassName(),
                    cls.getType().getFullyQualifiedName(), Map.of("java_kind", classKind(cls)));
            addEdge(packageId, classId, Analysis.EdgeType.EDGE_TYPE_CONTAINS, Map.of("provenance", "sootup"));

            Optional<? extends ClassType> superclass = cls.getSuperclass();
            if (superclass.isPresent()) {
                ClassType target = superclass.get();
                addTypeNode(target);
                addEdge(classId, classId(target), Analysis.EdgeType.EDGE_TYPE_EXTENDS, Map.of("provenance", "sootup"));
            }

            for (ClassType iface : sortClassTypes(cls.getInterfaces())) {
                addTypeNode(iface);
                addEdge(classId, classId(iface),
                        cls.isInterface() ? Analysis.EdgeType.EDGE_TYPE_EXTENDS : Analysis.EdgeType.EDGE_TYPE_IMPLEMENTS,
                        Map.of("provenance", "sootup"));
            }

            List<JavaSootField> fields = new ArrayList<>(cls.getFields());
            fields.sort(Comparator.comparing(field -> field.getSignature().toString()));
            for (JavaSootField field : fields) {
                String fieldId = "field:" + field.getSignature();
                addNode(fieldId, Analysis.NodeType.NODE_TYPE_FIELD, field.getName(), field.getSignature().toString(),
                        Map.of("signature", field.getSignature().toString()));
                addEdge(classId, fieldId, Analysis.EdgeType.EDGE_TYPE_DEFINES, Map.of("provenance", "sootup"));
                emitFieldType(fieldId, field.getSignature().getType());
            }

            List<JavaSootMethod> methods = new ArrayList<>(cls.getMethods());
            methods.sort(Comparator.comparing(method -> method.getSignature().toString()));
            for (JavaSootMethod method : methods) {
                emitMethod(cls, classId, method);
            }
        }

        private void emitMethod(JavaSootClass owner, String classId, JavaSootMethod method) {
            String methodId = methodId(method.getSignature());
            addNode(methodId, Analysis.NodeType.NODE_TYPE_METHOD, method.getName(), method.getSignature().toString(),
                    Map.of("signature", method.getSignature().toString()));
            addEdge(classId, methodId, Analysis.EdgeType.EDGE_TYPE_DEFINES, Map.of("provenance", "sootup"));
            emitMethodSignature(methodId, method);
            emitOverrideEdges(owner, method);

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
                addEdge(methodId, stmtId, Analysis.EdgeType.EDGE_TYPE_CONTAINS, Map.of("provenance", "sootup"));

                if (stmt.isInvokableStmt()) {
                    stmt.asInvokableStmt().getInvokeExpr().ifPresent(invoke -> emitCall(methodId, invoke));
                }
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
            List<Type> params = method.getParameterTypes();
            for (int i = 0; i < params.size(); i++) {
                String paramId = methodId + ":param:" + i;
                addNode(paramId, Analysis.NodeType.NODE_TYPE_PARAMETER, "param_" + i, paramId,
                        Map.of("index", Integer.toString(i), "type", params.get(i).toString()));
                addEdge(methodId, paramId, Analysis.EdgeType.EDGE_TYPE_DEFINES, Map.of("provenance", "sootup"));
                String typeId = addTypeNode(params.get(i));
                addEdge(paramId, typeId, Analysis.EdgeType.EDGE_TYPE_ACCEPTS,
                        Map.of("provenance", "sootup", "index", Integer.toString(i)));
            }

            Type returnType = method.getReturnType();
            if (returnType != null && !"void".equals(returnType.toString())) {
                String typeId = addTypeNode(returnType);
                addEdge(methodId, typeId, Analysis.EdgeType.EDGE_TYPE_RETURNS, Map.of("provenance", "sootup"));
            }
        }

        private void emitFieldType(String fieldId, Type type) {
            if (type == null) {
                return;
            }
            String typeId = addTypeNode(type);
            addEdge(fieldId, typeId, Analysis.EdgeType.EDGE_TYPE_FIELD_OF_TYPE, Map.of("provenance", "sootup"));
        }

        private void emitOverrideEdges(JavaSootClass owner, JavaSootMethod method) {
            if (!hasOverrideAnnotation(method)) {
                return;
            }
            MethodSubSignature subSignature = method.getSubSignature();
            List<ClassType> parents = new ArrayList<>();
            owner.getSuperclass().ifPresent(parents::add);
            parents.addAll(sortClassTypes(owner.getInterfaces()));
            for (ClassType parent : parents) {
                JavaSootClass parentClass = classesByName.get(parent.getFullyQualifiedName());
                if (parentClass == null) {
                    continue;
                }
                for (JavaSootMethod parentMethod : parentClass.getMethods()) {
                    if (parentMethod.getSubSignature().equals(subSignature)) {
                        addEdge(methodId(method.getSignature()), methodId(parentMethod.getSignature()),
                                Analysis.EdgeType.EDGE_TYPE_OVERRIDES, Map.of("provenance", "override_annotation"));
                    }
                }
            }
        }

        private void emitCall(String sourceMethodId, AbstractInvokeExpr invoke) {
            MethodSignature signature = invoke.getMethodSignature();
            String targetMethodId = methodId(signature);
            ClassType owner = signature.getDeclClassType();
            addTypeNode(owner);
            addNode(targetMethodId, Analysis.NodeType.NODE_TYPE_METHOD, signature.getName(), signature.toString(),
                    Map.of("signature", signature.toString(), "external", "true"));
            addEdge(sourceMethodId, targetMethodId, Analysis.EdgeType.EDGE_TYPE_CALLS, Map.of("provenance", "sootup"));
        }

        private void emitCfgEdges(Body body, StmtGraph<?> graph, Stmt stmt, String sourceId, Map<Stmt, String> stmtIds) {
            if (stmt instanceof JIfStmt) {
                JIfStmt ifStmt = (JIfStmt) stmt;
                List<Stmt> targets = ifStmt.getTargetStmts(body);
                addBranchTarget(sourceId, targets, JIfStmt.TRUE_BRANCH_IDX, stmtIds,
                        Analysis.EdgeType.EDGE_TYPE_CFG_TRUE_BRANCH);
                addBranchTarget(sourceId, targets, JIfStmt.FALSE_BRANCH_IDX, stmtIds,
                        Analysis.EdgeType.EDGE_TYPE_CFG_FALSE_BRANCH);
            } else {
                Analysis.EdgeType type = stmt instanceof JSwitchStmt
                        ? Analysis.EdgeType.EDGE_TYPE_CFG_NEXT
                        : Analysis.EdgeType.EDGE_TYPE_CFG_NEXT;
                for (Stmt successor : graph.successors(stmt)) {
                    String targetId = stmtIds.get(successor);
                    if (targetId != null) {
                        addEdge(sourceId, targetId, type, Map.of("provenance", "sootup"));
                    }
                }
            }

            for (Stmt successor : graph.exceptionalSuccessors(stmt).values()) {
                String targetId = stmtIds.get(successor);
                if (targetId != null) {
                    addEdge(sourceId, targetId, Analysis.EdgeType.EDGE_TYPE_CFG_NEXT,
                            Map.of("provenance", "sootup", "exceptional", "true"));
                }
            }
        }

        private void addBranchTarget(String sourceId, List<Stmt> targets, int index, Map<Stmt, String> stmtIds,
                                     Analysis.EdgeType edgeType) {
            if (index < 0 || index >= targets.size()) {
                return;
            }
            String targetId = stmtIds.get(targets.get(index));
            if (targetId != null) {
                addEdge(sourceId, targetId, edgeType, Map.of("provenance", "sootup"));
            }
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
            String id = classId(type);
            JavaSootClass known = classesByName.get(type.getFullyQualifiedName());
            Analysis.NodeType nodeType = known == null ? Analysis.NodeType.NODE_TYPE_CLASS : classNodeType(known);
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
            if (nodeKeys.add(id)) {
                result.nodes.add(Analysis.Node.newBuilder()
                        .setId(id)
                        .setType(type)
                        .setName(name)
                        .setQualifiedName(qualifiedName)
                        .putAllProperties(properties)
                        .build());
                result.nodesByType.merge(type.name(), 1L, Long::sum);
            }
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
                                && !path.toString().contains("/target/generated-sources/"))
                        .sorted()
                        .collect(Collectors.toList());
            }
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
