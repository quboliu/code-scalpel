import io.shiftleft.semanticcpg.language._
import io.joern.dataflowengineoss.DefaultSemantics
import io.joern.dataflowengineoss.passes.reachingdef.ReachingDefPass
import io.joern.x2cpg.passes.base.TypeRefPass
import io.joern.x2cpg.passes.callgraph.{DynamicCallLinker, NaiveCallLinker, StaticCallLinker}
import io.joern.x2cpg.passes.controlflow.CfgCreationPass
import io.joern.x2cpg.passes.typerelations.{AliasLinkerPass, FieldAccessLinkerPass, TypeHierarchyPass}
import java.io.ByteArrayOutputStream
import java.nio.file.{Files, Paths}
import scala.collection.mutable
import scala.jdk.CollectionConverters._

case class IRNode(
    id: String,
    nodeType: Int,
    nodeTypeName: String,
    name: String,
    qualifiedName: String,
    location: IRLocation,
    properties: Map[String, String]
)

case class IRLocation(
    filePath: String,
    startLine: Int,
    startColumn: Int,
    endLine: Int,
    endColumn: Int
)

case class IREdge(
    sourceId: String,
    targetId: String,
    edgeType: Int,
    edgeTypeName: String,
    properties: Map[String, String]
)

object IrEnum {
  val Package = 1
  val File = 2
  val Class = 3
  val Struct = 4
  val Interface = 5
  val Function = 6
  val Method = 7
  val Variable = 8
  val Constant = 9
  val Enum = 10
  val TypeAlias = 11
  val Field = 12
  val Parameter = 13
  val BasicBlock = 14
  val Module = 15
  val NamedType = 16
  val Result = 17
  val TypeParam = 18

  val Contains = 1
  val Defines = 2
  val Calls = 3
  val Imports = 4
  val Implements = 5
  val Extends = 6
  val References = 8
  val Returns = 9
  val Accepts = 10
  val Reads = 11
  val Writes = 12
  val Instantiates = 13
  val CfgNext = 14
  val CfgTrue = 15
  val CfgFalse = 16
  val Declares = 17
  val Aliases = 18
  val FieldOfType = 19
  val SendsTo = 22
  val ReceivesFrom = 23
  val Launches = 25

  val nodeNames: Map[Int, String] = Map(
    Package -> "PACKAGE",
    File -> "FILE",
    Class -> "CLASS",
    Struct -> "STRUCT",
    Interface -> "INTERFACE",
    Function -> "FUNCTION",
    Method -> "METHOD",
    Variable -> "VARIABLE",
    Constant -> "CONSTANT",
    Enum -> "ENUM",
    TypeAlias -> "TYPE_ALIAS",
    Field -> "FIELD",
    Parameter -> "PARAMETER",
    BasicBlock -> "BASIC_BLOCK",
    Module -> "MODULE",
    NamedType -> "NAMED_TYPE",
    Result -> "RESULT",
    TypeParam -> "TYPE_PARAM"
  )

  val edgeNames: Map[Int, String] = Map(
    Contains -> "CONTAINS",
    Defines -> "DEFINES",
    Calls -> "CALLS",
    Imports -> "IMPORTS",
    Implements -> "IMPLEMENTS",
    Extends -> "EXTENDS",
    References -> "REFERENCES",
    Returns -> "RETURNS",
    Accepts -> "ACCEPTS",
    Reads -> "READS",
    Writes -> "WRITES",
    Instantiates -> "INSTANTIATES",
    CfgNext -> "CFG_NEXT",
    CfgTrue -> "CFG_TRUE_BRANCH",
    CfgFalse -> "CFG_FALSE_BRANCH",
    Declares -> "DECLARES",
    Aliases -> "ALIASES",
    FieldOfType -> "FIELD_OF_TYPE",
    SendsTo -> "SENDS_TO",
    ReceivesFrom -> "RECEIVES_FROM",
    Launches -> "LAUNCHES"
  )
}

object Reflect {
  def noArg(obj: Any, name: String): Option[Any] = {
    try {
      val method = obj.getClass.getMethods.find(m => m.getName == name && m.getParameterCount == 0)
      method.map(_.invoke(obj))
    } catch {
      case _: Throwable => None
    }
  }

  private def propertyKeys(name: String): Seq[String] = {
    val snake = name.replaceAll("([a-z0-9])([A-Z])", "$1_$2").toUpperCase
    Seq(name, name.toUpperCase, snake).distinct
  }

  def property(obj: Any, name: String): Option[Any] = {
    noArg(obj, "propertiesMap").flatMap {
      case m: scala.collection.Map[_, _] =>
        val typed = m.asInstanceOf[scala.collection.Map[Any, Any]]
        propertyKeys(name).view.flatMap(key => typed.get(key)).headOption
      case m: java.util.Map[_, _] =>
        val typed = m.asInstanceOf[java.util.Map[Any, Any]]
        propertyKeys(name).view.map(key => typed.get(key)).find(_ != null)
      case _ => None
    }
  }

  def first(obj: Any, names: String*): Option[Any] =
    names.view.flatMap(name => noArg(obj, name).orElse(property(obj, name))).headOption

  def asString(value: Any): String = value match {
    case null => ""
    case opt: Option[_] => opt.map(asString).getOrElse("")
    case seq: Seq[_] => seq.map(asString).filter(_.nonEmpty).mkString(",")
    case arr: Array[_] => arr.map(asString).filter(_.nonEmpty).mkString(",")
    case it: java.lang.Iterable[_] => it.asScala.map(asString).filter(_.nonEmpty).mkString(",")
    case other => other.toString
  }

  def str(obj: Any, names: String*): String = first(obj, names: _*).map(asString).getOrElse("")

  def int(obj: Any, names: String*): Int = {
    first(obj, names: _*) match {
      case Some(opt: Option[_]) => opt.flatMap(v => scala.util.Try(asString(v).toInt).toOption).getOrElse(0)
      case Some(v) => scala.util.Try(asString(v).toInt).getOrElse(0)
      case None => 0
    }
  }

  def stringList(obj: Any, names: String*): Seq[String] = {
    first(obj, names: _*) match {
      case Some(null) => Seq.empty
      case Some(opt: Option[_]) => opt.toSeq.flatMap(v => stringListValue(v))
      case Some(v) => stringListValue(v)
      case None => Seq.empty
    }
  }

  private def stringListValue(value: Any): Seq[String] = value match {
    case null => Seq.empty
    case s: String => splitListLike(s)
    case seq: Seq[_] => seq.map(asString).filter(_.nonEmpty)
    case arr: Array[_] => arr.toSeq.map(asString).filter(_.nonEmpty)
    case it: java.lang.Iterable[_] => it.asScala.toSeq.map(asString).filter(_.nonEmpty)
    case other => splitListLike(other.toString)
  }

  private def splitListLike(value: String): Seq[String] = {
    value.stripPrefix("List(").stripPrefix("Seq(").stripSuffix(")")
      .split(",").toSeq.map(_.trim).filter(_.nonEmpty)
  }

  def iter(value: Any): Iterator[Any] = value match {
    case null => Iterator.empty
    case it: java.util.Iterator[_] => it.asScala.asInstanceOf[Iterator[Any]]
    case it: java.lang.Iterable[_] => it.iterator().asScala.asInstanceOf[Iterator[Any]]
    case it: Iterator[_] => it.asInstanceOf[Iterator[Any]]
    case seq: Seq[_] => seq.iterator.asInstanceOf[Iterator[Any]]
    case arr: Array[_] => arr.iterator.asInstanceOf[Iterator[Any]]
    case other => Iterator(other)
  }
}

object Proto {
  private def key(field: Int, wireType: Int): Int = (field << 3) | wireType

  def message(fields: Seq[Array[Byte]]): Array[Byte] = {
    val out = new ByteArrayOutputStream()
    fields.foreach(out.write)
    out.toByteArray
  }

  def str(field: Int, value: String): Array[Byte] = {
    if (value == null || value.isEmpty) Array.emptyByteArray
    else len(field, value.getBytes("UTF-8"))
  }

  def int64(field: Int, value: Long): Array[Byte] = {
    if (value == 0L) Array.emptyByteArray else tag(field, 0) ++ varint(value)
  }

  def int32(field: Int, value: Int): Array[Byte] = {
    if (value == 0) Array.emptyByteArray else tag(field, 0) ++ varint(value.toLong)
  }

  def enumValue(field: Int, value: Int): Array[Byte] = int32(field, value)

  def len(field: Int, bytes: Array[Byte]): Array[Byte] = tag(field, 2) ++ varint(bytes.length.toLong) ++ bytes

  def tag(field: Int, wireType: Int): Array[Byte] = varint(key(field, wireType).toLong)

  def varint(value: Long): Array[Byte] = {
    val out = new ByteArrayOutputStream()
    var v = value
    while ((v & ~0x7fL) != 0L) {
      out.write(((v & 0x7fL) | 0x80L).toInt)
      v = v >>> 7
    }
    out.write(v.toInt)
    out.toByteArray
  }

  def mapStringString(field: Int, key: String, value: String): Array[Byte] = {
    len(field, message(Seq(str(1, key), str(2, value))))
  }

  def mapStringInt64(field: Int, key: String, value: Long): Array[Byte] = {
    len(field, message(Seq(str(1, key), int64(2, value))))
  }
}

object Encoder {
  def location(loc: IRLocation): Array[Byte] = Proto.message(Seq(
    Proto.str(1, loc.filePath),
    Proto.int32(2, loc.startLine),
    Proto.int32(3, loc.startColumn),
    Proto.int32(4, loc.endLine),
    Proto.int32(5, loc.endColumn)
  ))

  def node(n: IRNode): Array[Byte] = {
    val props = n.properties.toSeq.sortBy(_._1).map { case (k, v) => Proto.mapStringString(6, k, v) }
    Proto.message(Seq(
      Proto.str(1, n.id),
      Proto.enumValue(2, n.nodeType),
      Proto.str(3, n.name),
      Proto.str(4, n.qualifiedName),
      Proto.len(5, location(n.location))
    ) ++ props)
  }

  def edge(e: IREdge): Array[Byte] = {
    val props = e.properties.toSeq.sortBy(_._1).map { case (k, v) => Proto.mapStringString(4, k, v) }
    Proto.message(Seq(
      Proto.str(1, e.sourceId),
      Proto.str(2, e.targetId),
      Proto.enumValue(3, e.edgeType)
    ) ++ props)
  }

  def timestamp(epochSeconds: Long): Array[Byte] = Proto.message(Seq(Proto.int64(1, epochSeconds)))

  def metrics(
      fileCount: Long,
      nodeCount: Long,
      edgeCount: Long,
      durationMs: Long,
      nodesByType: Map[String, Long],
      edgesByType: Map[String, Long]
  ): Array[Byte] = {
    val nodeMaps = nodesByType.toSeq.sortBy(_._1).map { case (k, v) => Proto.mapStringInt64(6, k, v) }
    val edgeMaps = edgesByType.toSeq.sortBy(_._1).map { case (k, v) => Proto.mapStringInt64(7, k, v) }
    Proto.message(Seq(
      Proto.int64(1, fileCount),
      Proto.int64(3, nodeCount),
      Proto.int64(4, edgeCount),
      Proto.int64(5, durationMs)
    ) ++ nodeMaps ++ edgeMaps)
  }

  def analysisResult(
      projectId: String,
      language: String,
      analyzerVersion: String,
      analyzedAtSeconds: Long,
      nodes: Seq[IRNode],
      edges: Seq[IREdge],
      durationMs: Long
  ): Array[Byte] = {
    val nodesByType = nodes.groupBy(_.nodeTypeName).view.mapValues(_.size.toLong).toMap
    val edgesByType = edges.groupBy(_.edgeTypeName).view.mapValues(_.size.toLong).toMap
    val fileCount = nodes.count(_.nodeType == IrEnum.File).toLong
    Proto.message(Seq(
      Proto.str(1, projectId),
      Proto.str(3, language),
      Proto.str(4, analyzerVersion),
      Proto.len(5, timestamp(analyzedAtSeconds))
    ) ++ nodes.map(n => Proto.len(10, node(n))) ++
      edges.map(e => Proto.len(11, edge(e))) ++
      Seq(Proto.len(12, metrics(fileCount, nodes.size, edges.size, durationMs, nodesByType, edgesByType))))
  }
}

object Mapping {
  import IrEnum._

  private val typeTargets = Set(Class, Struct, Interface, Enum, NamedType, TypeAlias, TypeParam)
  private val callable = Set(Function, Method)
  private val sourceRefs = Set(Function, Method, File, Field, Parameter, Result, Variable, Constant)
  private val targetRefs = Set(Class, Struct, Interface, Enum, Function, Method, Variable, Constant, Field, NamedType, TypeAlias)

  def nodeType(label: String, code: String, kind: String, language: String): Option[Int] = {
    val raw = (code + " " + kind).toLowerCase
    label match {
      case "NAMESPACE" | "NAMESPACE_BLOCK" => Some(Package)
      case "FILE" => Some(File)
      case "TYPE_DECL" => typeDeclKind(code, raw, language)
      case "METHOD" => Some(Method)
      case "MEMBER" => Some(Field)
      case "METHOD_PARAMETER_IN" => Some(Parameter)
      case "METHOD_RETURN" => Some(Result)
      case "LOCAL" | "IDENTIFIER" => Some(Variable)
      case "FIELD_IDENTIFIER" => Some(Field)
      case "TYPE_REF" => Some(NamedType)
      case "BLOCK" | "CALL" | "RETURN" | "CONTROL_STRUCTURE" => Some(BasicBlock)
      case "LITERAL" => Some(Constant)
      case _ => None
    }
  }

  // Language-aware TYPE_DECL classification (audit A1; runtime-坐实 in task
  // 202606202200-joern-crosslang-facts/02-current-state.md). The old code did
  // substring matching on `code`, which (a) labelled c2cpg's per-function
  // method-type TYPE_DECLs (C: code = bare function name; C++: code = a method
  // signature) plus the `<global>` namespace TYPE_DECL as Class, and (b) for
  // Rust let a `trait@...` doc-comment link out-prioritise the real `struct`
  // keyword. Only c/cpp/rust are specialised here; python and any other
  // language keep the original generic behaviour byte-for-byte.
  private def typeDeclKind(code: String, raw: String, language: String): Option[Int] =
    language match {
      case "rust" => Some(rustTypeKind(code).getOrElse(Struct)) // Rust has no class; default Struct
      case "c"    => cTypeKind(code.toLowerCase, isCpp = false) // None drops function / <global> phantoms
      case "cpp"  => cTypeKind(code.toLowerCase, isCpp = true)
      case _      => genericTypeDecl(raw)                       // python & others: unchanged
    }

  // Original generic TYPE_DECL logic, preserved verbatim for python/other.
  private def genericTypeDecl(raw: String): Option[Int] =
    if (raw.contains("interface") || raw.contains("trait")) Some(Interface)
    else if (raw.contains("struct")) Some(Struct)
    else if (raw.contains("enum")) Some(Enum)
    else if (raw.contains("alias")) Some(TypeAlias)
    else Some(Class)

  private def isWordChar(c: Char): Boolean =
    (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_'

  // Whole-word keyword test so e.g. "reconstruct" does not match "struct".
  private def containsWord(haystack: String, word: String): Boolean = {
    var from = haystack.indexOf(word)
    var found = false
    while (!found && from >= 0) {
      val before = if (from == 0) ' ' else haystack.charAt(from - 1)
      val afterIdx = from + word.length
      val after = if (afterIdx >= haystack.length) ' ' else haystack.charAt(afterIdx)
      if (!isWordChar(before) && !isWordChar(after)) found = true
      else from = haystack.indexOf(word, from + 1)
    }
    found
  }

  // C / C++ real types always carry a type keyword in `code`. Anything without
  // one is a c2cpg method-type / `<global>` phantom -> None (dropped); the real
  // Method node already exists. struct/union/enum/class are checked before the
  // `typedef` fallback so "typedef struct {...} X" stays Struct; only keyword-
  // less typedef aliases (e.g. "typedef CRITICAL_SECTION sslLockType;") become
  // TypeAlias. C has no class, so it can only yield Struct/Enum/TypeAlias.
  private def cTypeKind(raw: String, isCpp: Boolean): Option[Int] =
    if (containsWord(raw, "enum")) Some(Enum)
    else if (containsWord(raw, "union") || containsWord(raw, "struct")) Some(Struct)
    else if (isCpp && containsWord(raw, "class")) Some(Class)
    else if (containsWord(raw, "typedef")) Some(TypeAlias)
    else None

  // Rust item kind from the declaration line. Doc-comment ('/'-prefixed),
  // block-comment ('*'-prefixed) and attribute ('#'-prefixed) lines are skipped
  // so a struct's `trait@...` doc link no longer wins. Visibility / unsafe /
  // default / auto modifiers are stripped before reading the keyword. None means
  // no nominal type keyword found (e.g. StreamMap, whose code is doc-only); the
  // caller then defaults to Struct.
  private def rustTypeKind(code: String): Option[Int] = {
    val lines = code.split("\n")
    var i = 0
    var done = false
    var result: Option[Int] = None
    while (!done && i < lines.length) {
      val line = lines(i).trim
      if (line.nonEmpty && !line.startsWith("/") && !line.startsWith("*") && !line.startsWith("#")) {
        var decl = line
        if (decl.startsWith("pub")) {
          decl = decl.substring(3).trim
          if (decl.startsWith("(")) {
            val close = decl.indexOf(')')
            decl = if (close >= 0) decl.substring(close + 1).trim else decl
          }
        }
        decl = decl.stripPrefix("unsafe ").stripPrefix("default ").stripPrefix("auto ").trim
        val token = decl.split("[\\s<({:;]").headOption.getOrElse("")
        result = token match {
          case "struct" | "union" => Some(Struct)
          case "enum"             => Some(Enum)
          case "trait"            => Some(Interface)
          case "type"             => Some(TypeAlias)
          case _                  => None
        }
        done = true
      }
      i += 1
    }
    result
  }

  private def cleanName(s: String): String =
    Option(s).getOrElse("").trim.stripPrefix("Option(").stripSuffix(")")

  // audit A2: returns (name, qualifiedName) for a namespace/package node. When
  // Joern emits a placeholder namespace name (empty or `<...>` such as
  // `<global>` / `<unknown>` / `<unresolvedNamespace>` / `<anonymous>`), derive
  // the package from the file directory; a real namespace name is preserved.
  def packageIdentity(rawName: String, fileName: String, baseName: String, baseQn: String): (String, String) = {
    val nm = cleanName(rawName)
    if (nm.nonEmpty && !nm.startsWith("<")) (baseName, baseQn) // real namespace, keep it
    else dirPackage(fileName).getOrElse((baseName, baseQn))
  }

  // path.Dir of the file -> (lastSegment, fullDirPath); matches map_geojson.go's
  // path.Dir(FileID). None when there is no usable directory (top-level file,
  // `<unknown>`, empty).
  def dirPackage(fileName: String): Option[(String, String)] = {
    val f = cleanName(fileName).replace('\\', '/')
    if (f.isEmpty || f.startsWith("<") || f == "N/A") None
    else {
      val slash = f.lastIndexOf('/')
      if (slash <= 0) None
      else {
        val dir = f.substring(0, slash)
        val seg = dir.substring(dir.lastIndexOf('/') + 1)
        if (seg.isEmpty) None else Some((seg, dir))
      }
    }
  }

  def edgeAllowed(edgeType: Int, srcType: Int, dstType: Int): Boolean = edgeType match {
    case Contains =>
      Set(Module, Package, File, Function, Method).contains(srcType) &&
        Set(Module, Package, File, Class, Struct, Interface, Enum, Function, Method, Variable, Constant, TypeAlias, NamedType, BasicBlock).contains(dstType)
    case Defines =>
      Set(Class, Struct, Interface, Enum, NamedType, Function, Method).contains(srcType) &&
        Set(Method, Field, Parameter, Result).contains(dstType)
    case Calls => callable.contains(srcType) && callable.contains(dstType)
    case Imports =>
      Set(Package, File, Module).contains(srcType) &&
        Set(Package, Module, Class, Interface, Enum, NamedType, TypeAlias, Function, Method).contains(dstType)
    case Implements => Set(Class, Struct, Interface, NamedType).contains(srcType) && Set(Interface, Class).contains(dstType)
    case Extends => Set(Class, Struct, Interface).contains(srcType) && Set(Class, Struct, Interface).contains(dstType)
    case References => sourceRefs.contains(srcType) && targetRefs.contains(dstType)
    case Reads => Set(Function, Method, BasicBlock).contains(srcType) && Set(Variable, Constant, Field, Parameter).contains(dstType)
    case Writes => Set(Function, Method, BasicBlock).contains(srcType) && Set(Variable, Field, Parameter).contains(dstType)
    case Instantiates => Set(Function, Method, BasicBlock).contains(srcType) && typeTargets.contains(dstType)
    case CfgNext | CfgTrue | CfgFalse => srcType == BasicBlock && dstType == BasicBlock
    case Declares =>
      srcType == File &&
        Set(Function, Method, Class, Struct, Interface, Enum, Variable, Constant, TypeAlias, NamedType).contains(dstType)
    case Accepts => srcType == Parameter && typeTargets.contains(dstType)
    case Returns => Set(Result, Function, Method).contains(srcType) && typeTargets.contains(dstType)
    case Aliases => Set(TypeAlias, NamedType).contains(srcType) && typeTargets.contains(dstType)
    case FieldOfType => srcType == Field && Set(Class, Struct, Interface, Enum, NamedType, TypeAlias).contains(dstType)
    case SendsTo | ReceivesFrom =>
      Set(Function, Method, BasicBlock).contains(srcType) &&
        Set(Variable, Field, Parameter, BasicBlock).contains(dstType)
    case Launches =>
      Set(Function, Method, BasicBlock).contains(srcType) &&
        Set(Function, Method, BasicBlock).contains(dstType)
    case _ => false
  }

  def isStrong(edgeType: Int): Boolean = Set(Contains, Defines, Declares, Implements, Extends, Aliases, FieldOfType).contains(edgeType)

  def strictSourceOut(edgeType: Int): Boolean = Set(Accepts, Aliases, FieldOfType, CfgTrue, CfgFalse).contains(edgeType)
}

@main def main(cpgPath: String, outPath: String, language: String): Unit = {
  val startNanos = System.nanoTime()
  val projectName = Paths.get(cpgPath).getFileName.toString.replaceAll("[^A-Za-z0-9_.-]", "_") + "-" + System.currentTimeMillis().toString
  val loadedCpg = importCpg(cpgPath, projectName, false).getOrElse(cpg)

  def runSemanticOverlayPass(name: String)(run: => Unit): Unit = {
    val passStart = System.nanoTime()
    try {
      run
      val durationMs = (System.nanoTime() - passStart) / 1000000L
      System.err.println(s"semantic_overlay.${name}=ok duration_ms=${durationMs}")
    } catch {
      case t: Throwable =>
        val message = Option(t.getMessage).getOrElse(t.getClass.getName)
        System.err.println(s"semantic_overlay.${name}=warning ${t.getClass.getSimpleName}: ${message}")
    }
  }

  runSemanticOverlayPass("type-ref") {
    new TypeRefPass(loadedCpg).createAndApply()
  }
  runSemanticOverlayPass("type-hierarchy") {
    new TypeHierarchyPass(loadedCpg).createAndApply()
  }
  runSemanticOverlayPass("alias-linker") {
    new AliasLinkerPass(loadedCpg).createAndApply()
  }
  runSemanticOverlayPass("field-access-linker") {
    new FieldAccessLinkerPass(loadedCpg).createAndApply()
  }
  runSemanticOverlayPass("cfg-creation") {
    new CfgCreationPass(loadedCpg).createAndApply()
  }
  runSemanticOverlayPass("static-call-linker") {
    new StaticCallLinker(loadedCpg).createAndApply()
  }
  runSemanticOverlayPass("dynamic-call-linker") {
    new DynamicCallLinker(loadedCpg).createAndApply()
  }
  runSemanticOverlayPass("naive-call-linker") {
    new NaiveCallLinker(loadedCpg).createAndApply()
  }
  runSemanticOverlayPass("reaching-def") {
    implicit val semantics: io.joern.dataflowengineoss.semanticsloader.Semantics = DefaultSemantics()
    new ReachingDefPass(loadedCpg, 4000).createAndApply()
  }

  val graph = loadedCpg.graph
  val graphNodes = Reflect.first(graph, "allNodes", "nodes").map(Reflect.iter).getOrElse(Iterator.empty).toVector
  val graphEdges = Reflect.first(graph, "allEdges", "edges").map(Reflect.iter).getOrElse(Iterator.empty).toVector

  def label(obj: Any): String = Reflect.str(obj, "label")
  def cpgId(obj: Any): Long = Reflect.str(obj, "id").toLong
  def irId(obj: Any): String = "cpg:" + cpgId(obj).toString

  val rawById = graphNodes.map(n => cpgId(n) -> n).toMap

  val astParent = mutable.Map.empty[Long, Long]
  val astChildren = mutable.Map.empty[Long, mutable.ArrayBuffer[Long]]
  graphEdges.foreach { edge =>
    if (label(edge) == "AST") {
      for {
        out <- Reflect.first(edge, "outNode", "src")
        in <- Reflect.first(edge, "inNode", "dst")
      } {
        val outCpgId = cpgId(out)
        val inCpgId = cpgId(in)
        astParent(inCpgId) = outCpgId
        astChildren.getOrElseUpdate(outCpgId, mutable.ArrayBuffer.empty) += inCpgId
      }
    }
  }

  val irNodes = graphNodes.flatMap { n =>
    val cpgLabel = label(n)
    val code = Reflect.str(n, "code")
    val kind = Reflect.str(n, "kind")
    Mapping.nodeType(cpgLabel, code, kind, language).map { nt =>
      val declaredFullName = Reflect.str(n, "fullName", "fullNameOption", "methodFullName")
      val typeFullName = Reflect.str(n, "typeFullName")
      val fullName =
        if (declaredFullName.nonEmpty) declaredFullName
        else if (Set("TYPE_DECL", "TYPE_REF").contains(cpgLabel)) typeFullName
        else ""
      val fileName = Reflect.str(n, "filename", "fileName")
      val baseName = Seq(Reflect.str(n, "name"), fullName.split("[.$:/#]").lastOption.getOrElse(""), code.take(80), cpgLabel + ":" + cpgId(n).toString)
        .find(_.nonEmpty).get
      val baseQn = Seq(fullName, fileName, baseName).find(_.nonEmpty).getOrElse(baseName)
      // audit A2: derive package name/qualifiedName from the file directory
      // (path.Dir, matching map_geojson.go's path.Dir(FileID)) when Joern emits
      // a placeholder namespace (<global> / <unknown> / <unresolvedNamespace> /
      // <anonymous>). Real namespaces (e.g. C++ leveldb) are preserved.
      val (name, qn) =
        if (Set("NAMESPACE", "NAMESPACE_BLOCK").contains(cpgLabel))
          Mapping.packageIdentity(Reflect.str(n, "name"), fileName, baseName, baseQn)
        else (baseName, baseQn)
      val props = Map(
        "cpg_id" -> cpgId(n).toString,
        "cpg_label" -> cpgLabel,
        "code" -> code,
        "signature" -> Reflect.str(n, "signature"),
        "type_full_name" -> typeFullName,
        "method_full_name" -> Reflect.str(n, "methodFullName")
      ).filter { case (_, v) => v.nonEmpty }
      IRNode(
        id = irId(n),
        nodeType = nt,
        nodeTypeName = IrEnum.nodeNames(nt),
        name = name,
        qualifiedName = qn,
        location = IRLocation(
          filePath = fileName,
          startLine = Reflect.int(n, "lineNumber"),
          startColumn = Reflect.int(n, "columnNumber"),
          endLine = Reflect.int(n, "lineNumberEnd"),
          endColumn = Reflect.int(n, "columnNumberEnd")
        ),
        properties = props
      )
    }
  }

  val nodeById = irNodes.map(n => n.id -> n).toMap
  val nodeByCpgId = irNodes.map(n => n.id.stripPrefix("cpg:").toLong -> n).toMap
  val typeNodeTypes = Set(IrEnum.Class, IrEnum.Struct, IrEnum.Interface, IrEnum.Enum, IrEnum.NamedType, IrEnum.TypeAlias, IrEnum.TypeParam)
  val callableNodeTypes = Set(IrEnum.Function, IrEnum.Method)

  def cleanKey(value: String): String = Option(value).getOrElse("").trim.stripPrefix("Option(").stripSuffix(")")

  def shortName(value: String): String =
    cleanKey(value).split("[.$:/#<>]").filter(_.nonEmpty).lastOption.getOrElse("")

  def normalizedSymbol(value: String): String =
    cleanKey(value)
      .replace("::", ".")
      .replace("/", ".")
      .replace("#", ".")
      .replaceAll("""\s+""", "")

  def normalizedType(value: String): String = {
    var out = normalizedSymbol(value)
    if (out == "const") out = ""
    else if (out.startsWith("const.")) out = out.stripPrefix("const.")
    out = out.replaceAll("""^[&*]+""", "")
    out = out.replaceAll("""[&*]+$""", "")
    out = out.replaceAll("""\[[0-9]*\]$""", "")
    out = out.replaceAll("""<.*>""", "")
    out.stripPrefix("Option[").stripSuffix("]")
  }

  def usefulName(value: String): Boolean = {
    val v = cleanKey(value)
    v.nonEmpty && v != "<empty>" && v != "<unknownFullName>" && v != "ANY" && v != "VOID"
  }

  def fileCandidates(value: String): Seq[String] = {
    val v = cleanKey(value)
    val base = v.split("[/\\\\]").filter(_.nonEmpty).lastOption.getOrElse(v)
    Seq(v, normalizedSymbol(v), base).filter(usefulName).distinct
  }

  def uniqueIndex(nodes: Seq[IRNode], keysOf: IRNode => Seq[String]): Map[String, IRNode] = {
    val seen = mutable.Map.empty[String, IRNode]
    val duplicate = mutable.Set.empty[String]
    nodes.foreach { node =>
      keysOf(node).map(cleanKey).filter(usefulName).distinct.foreach { key =>
        seen.get(key) match {
          case Some(existing) if existing.id != node.id => duplicate += key
          case Some(_) =>
          case None => seen(key) = node
        }
      }
    }
    seen.filterNot { case (key, _) => duplicate.contains(key) }.toMap
  }

  val typeNodes = irNodes.filter(n => typeNodeTypes.contains(n.nodeType))
  val callableNodes = irNodes.filter(n => callableNodeTypes.contains(n.nodeType))
  val packageNodes = irNodes.filter(n => Set(IrEnum.Package, IrEnum.Module).contains(n.nodeType))
  val fileNodes = irNodes.filter(_.nodeType == IrEnum.File)

  val typeByFullName = uniqueIndex(typeNodes, n =>
    Seq(n.qualifiedName, n.name, n.properties.getOrElse("type_full_name", ""))
      .flatMap(v => Seq(v, normalizedSymbol(v), normalizedType(v), shortName(v)))
  )
  val callableByName = uniqueIndex(callableNodes, n =>
    Seq(n.qualifiedName, n.name, n.properties.getOrElse("method_full_name", ""))
      .flatMap(v => Seq(v, normalizedSymbol(v), shortName(v)))
  )
  val importTargetByName =
    typeByFullName ++
      callableByName ++
      uniqueIndex(packageNodes, n => Seq(n.qualifiedName, n.name).flatMap(v => Seq(v, normalizedSymbol(v), shortName(v))))
  val fileByName = uniqueIndex(fileNodes, n =>
    Seq(n.qualifiedName, n.name, n.location.filePath).flatMap(fileCandidates)
  )

  def enclosingCallableId(cpgNodeId: Long): Option[String] = {
    var current: Option[Long] = Some(cpgNodeId)
    var guard = 0
    while (current.nonEmpty && guard < 200) {
      nodeByCpgId.get(current.get) match {
        case Some(n) if callableNodeTypes.contains(n.nodeType) => return Some(n.id)
        case _ =>
      }
      current = astParent.get(current.get)
      guard += 1
    }
    None
  }

  def enclosingNodeId(cpgNodeId: Long, allowedTypes: Set[Int]): Option[String] = {
    var current: Option[Long] = Some(cpgNodeId)
    var guard = 0
    while (current.nonEmpty && guard < 200) {
      nodeByCpgId.get(current.get) match {
        case Some(n) if allowedTypes.contains(n.nodeType) => return Some(n.id)
        case _ =>
      }
      current = astParent.get(current.get)
      guard += 1
    }
    None
  }

  def astChildNodes(cpgNodeId: Long): Seq[Any] =
    astChildren.get(cpgNodeId).toSeq.flatten.flatMap(rawById.get)

  def lookupType(typeName: String): Option[IRNode] = {
    val candidates = Seq(typeName, normalizedSymbol(typeName), normalizedType(typeName), shortName(typeName))
      .map(cleanKey).filter(usefulName).distinct
    candidates.view.flatMap(typeByFullName.get).headOption
  }

  def lookupCallable(methodName: String): Option[IRNode] = {
    val candidates = Seq(methodName, normalizedSymbol(methodName), shortName(methodName))
      .map(cleanKey).filter(usefulName).distinct
    candidates.view.flatMap(callableByName.get).headOption
  }

  case class FastApiRoute(method: String, path: String, handlerId: String, callNodeId: String)

  val fastApiHttpMethods = Set("get", "post", "put", "delete", "patch", "options", "head")
  val decoratedDefName = """.*\bdef\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(.*""".r

  def parentRawNode(cpgNodeId: Long): Option[Any] =
    astParent.get(cpgNodeId).flatMap(rawById.get)

  def literalStringValue(code: String): Option[String] = {
    val trimmed = cleanKey(code).trim
    val value =
      if ((trimmed.startsWith("\"\"\"") && trimmed.endsWith("\"\"\"")) || (trimmed.startsWith("'''") && trimmed.endsWith("'''"))) {
        trimmed.drop(3).dropRight(3)
      } else if ((trimmed.startsWith("\"") && trimmed.endsWith("\"")) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        trimmed.drop(1).dropRight(1)
      } else ""
    Option(value).filter(v => v.startsWith("/"))
  }

  def firstRoutePathLiteral(callNodeId: Long): Option[String] =
    astChildNodes(callNodeId)
      .filter(child => label(child) == "LITERAL")
      .flatMap(child => literalStringValue(Reflect.str(child, "code")))
      .headOption

  def handlerNameCandidatesFromDecoratorWrapper(wrapper: Any): Seq[String] = {
    val wrapperId = cpgId(wrapper)
    val methodRefNames = astChildNodes(wrapperId)
      .filter(child => label(child) == "METHOD_REF")
      .flatMap { ref =>
        Seq(
          Reflect.str(ref, "methodFullName", "methodFullNameOption"),
          Reflect.str(ref, "fullName", "fullNameOption"),
          Reflect.str(ref, "name"),
          Reflect.str(ref, "code")
        )
      }
    val assignmentNames = parentRawNode(wrapperId).toSeq
      .filter(parent => label(parent) == "CALL" && Reflect.str(parent, "name") == "<operator>.assignment")
      .flatMap(parent => astChildNodes(cpgId(parent)))
      .filter(child => label(child) == "IDENTIFIER")
      .flatMap(child => Seq(Reflect.str(child, "name"), Reflect.str(child, "code")))
    val defNames = Reflect.str(wrapper, "code") match {
      case decoratedDefName(name) => Seq(name)
      case _ => Seq.empty
    }
    (methodRefNames ++ assignmentNames ++ defNames)
      .flatMap(v => Seq(v, normalizedSymbol(v), shortName(v)))
      .map(cleanKey)
      .filter(usefulName)
      .distinct
  }

  def fastApiRouteFromCall(n: Any): Option[FastApiRoute] = {
    val method = Reflect.str(n, "name").toLowerCase
    if (!fastApiHttpMethods.contains(method)) return None
    for {
      path <- firstRoutePathLiteral(cpgId(n))
      wrapper <- parentRawNode(cpgId(n))
      if label(wrapper) == "CALL"
      if astChildNodes(cpgId(wrapper)).exists(child => label(child) == "METHOD_REF")
      handler <- handlerNameCandidatesFromDecoratorWrapper(wrapper).view.flatMap(lookupCallable).headOption
    } yield FastApiRoute(
      method = method.toUpperCase,
      path = path,
      handlerId = handler.id,
      callNodeId = irId(n)
    )
  }

  def lookupImportTarget(name: String): Option[IRNode] = {
    val candidates = Seq(name, normalizedSymbol(name), normalizedType(name), shortName(name))
      .map(cleanKey).filter(usefulName).distinct
    candidates.view.flatMap(importTargetByName.get).headOption
  }

  def typeNamesFrom(obj: Any, names: String*): Seq[String] =
    names.flatMap(name => Reflect.stringList(obj, name)).map(cleanKey).filter(usefulName).distinct

  def importNameCandidates(n: Any): Seq[String] = {
    val direct = typeNamesFrom(
      n,
      "importedEntity",
      "importedEntityFullName",
      "importedAs",
      "importedName",
      "importedNamespace",
      "resolvedImportedEntity",
      "name"
    )
    val code = Reflect.str(n, "code")
    val fromCode =
      if (code.isEmpty) Seq.empty
      else code
        .replace("use ", " ")
        .replace("import ", " ")
        .replace("from ", " ")
        .replace("{", " ")
        .replace("}", " ")
        .replace(";", " ")
        .split("[,\\s]+").toSeq
        .map(_.trim).filter(usefulName)
    (direct ++ fromCode).distinct
  }

  def callNameCandidates(n: Any): Seq[String] =
    typeNamesFrom(n, "methodFullName", "methodFullNameOption", "name")

  def callOperationNames(n: Any): Seq[String] =
    callNameCandidates(n).flatMap(v => Seq(v, normalizedSymbol(v), shortName(v))).map(cleanKey).filter(usefulName).distinct

  def callOperationTargetId(n: Any): String =
    astChildNodes(cpgId(n))
      .flatMap(child => nodeByCpgId.get(cpgId(child)))
      .find(node => Set(IrEnum.Variable, IrEnum.Field, IrEnum.Parameter).contains(node.nodeType))
      .map(_.id)
      .getOrElse(irId(n))

  def constructorTypeCandidates(n: Any): Seq[String] = {
    val returnTypes = typeNamesFrom(n, "typeFullName", "typeFullNameOption", "dynamicTypeHintFullName", "dynamicTypeHintFullNameOption")
    val fromMethod = callNameCandidates(n).flatMap { raw =>
      val normalized = normalizedSymbol(raw)
      val stripped =
        if (shortName(normalized) == "new") normalized.stripSuffix(".new")
        else if (normalized.endsWith(".<init>")) normalized.stripSuffix(".<init>")
        else ""
      Seq(stripped, normalizedType(stripped)).filter(usefulName)
    }
    (returnTypes ++ fromMethod).map(normalizedType).filter(usefulName).distinct
  }

  def addEdge(
      buffer: mutable.ArrayBuffer[IREdge],
      srcId: String,
      dstId: String,
      edgeType: Int,
      props: Map[String, String] = Map.empty
  ): Unit = {
    val isCfg = Set(IrEnum.CfgNext, IrEnum.CfgTrue, IrEnum.CfgFalse).contains(edgeType)
    if (srcId == dstId && Mapping.isStrong(edgeType) && !isCfg) return
    for {
      src <- nodeById.get(srcId)
      dst <- nodeById.get(dstId)
      if Mapping.edgeAllowed(edgeType, src.nodeType, dst.nodeType)
    } {
      buffer += IREdge(srcId, dstId, edgeType, IrEnum.edgeNames(edgeType), props)
    }
  }

  val edgeBuffer = mutable.ArrayBuffer.empty[IREdge]
  val fastApiRoutesByHandler = mutable.Map.empty[String, mutable.ArrayBuffer[FastApiRoute]]

  graphEdges.foreach { edge =>
    val edgeLabel = label(edge)
    for {
      out <- Reflect.first(edge, "outNode", "src")
      in <- Reflect.first(edge, "inNode", "dst")
    } {
      val outId = irId(out)
      val inId = irId(in)
      val outCpgId = cpgId(out)
      val inCpgId = cpgId(in)
      val props = Map("cpg_label" -> edgeLabel).filter(_._2.nonEmpty)

      edgeLabel match {
        case "AST" | "CONTAINS" | "SOURCE_FILE" =>
          (nodeById.get(outId), nodeById.get(inId)) match {
            case (Some(src), Some(dst)) if src.nodeType == IrEnum.File =>
              addEdge(edgeBuffer, outId, inId, IrEnum.Declares, props)
              addEdge(edgeBuffer, outId, inId, IrEnum.Contains, props)
            case (Some(src), Some(dst)) if Set(IrEnum.Class, IrEnum.Struct, IrEnum.Interface, IrEnum.Enum, IrEnum.NamedType).contains(src.nodeType) &&
                Set(IrEnum.Method, IrEnum.Field).contains(dst.nodeType) =>
              addEdge(edgeBuffer, outId, inId, IrEnum.Defines, props)
            case (Some(src), Some(dst)) if Set(IrEnum.Method, IrEnum.Function).contains(src.nodeType) &&
                Set(IrEnum.Parameter, IrEnum.Result).contains(dst.nodeType) =>
              addEdge(edgeBuffer, outId, inId, IrEnum.Defines, props)
            case (Some(src), Some(dst)) if Mapping.edgeAllowed(IrEnum.Contains, src.nodeType, dst.nodeType) =>
              addEdge(edgeBuffer, outId, inId, IrEnum.Contains, props)
            case (Some(_), Some(_)) =>
              enclosingCallableId(outCpgId).foreach { callableId =>
                addEdge(edgeBuffer, callableId, inId, IrEnum.Contains, props + ("cpg_promoted_from" -> outId))
              }
            case _ =>
          }
        case "CALL" =>
          val src = enclosingCallableId(outCpgId).getOrElse(outId)
          val dst = if (nodeById.get(inId).exists(n => Set(IrEnum.Method, IrEnum.Function).contains(n.nodeType))) inId else enclosingCallableId(inCpgId).getOrElse(inId)
          addEdge(edgeBuffer, src, dst, IrEnum.Calls, props)
        case "IMPORTS" =>
          addEdge(edgeBuffer, outId, inId, IrEnum.Imports, props)
        case "BINDS" =>
          addEdge(edgeBuffer, outId, inId, IrEnum.Defines, props)
        case "INHERITS_FROM" =>
          (nodeById.get(outId), nodeById.get(inId)) match {
            case (Some(src), Some(dst)) =>
              val edgeType =
                if (dst.nodeType == IrEnum.Interface && src.nodeType != IrEnum.Interface) IrEnum.Implements
                else IrEnum.Extends
              addEdge(edgeBuffer, outId, inId, edgeType, props)
            case _ =>
          }
        case "ALIAS_OF" =>
          addEdge(edgeBuffer, outId, inId, IrEnum.Aliases, props)
        case "REF" =>
          val src = enclosingCallableId(outCpgId).getOrElse(outId)
          addEdge(edgeBuffer, src, inId, IrEnum.References, props)
        case "REACHING_DEF" =>
          val reader = enclosingCallableId(inCpgId).orElse(enclosingNodeId(inCpgId, Set(IrEnum.BasicBlock))).getOrElse(outId)
          val readTarget =
            if (nodeById.get(outId).exists(n => Set(IrEnum.Variable, IrEnum.Field, IrEnum.Parameter).contains(n.nodeType))) outId
            else inId
          addEdge(edgeBuffer, reader, readTarget, IrEnum.Reads, props)

          val writeTarget =
            if (nodeById.get(outId).exists(n => Set(IrEnum.Variable, IrEnum.Field, IrEnum.Parameter).contains(n.nodeType))) Some(outId)
            else if (nodeById.get(inId).exists(n => Set(IrEnum.Variable, IrEnum.Field, IrEnum.Parameter).contains(n.nodeType))) Some(inId)
            else None
          val writer =
            if (nodeById.get(outId).exists(n => Set(IrEnum.Function, IrEnum.Method).contains(n.nodeType))) Some(outId)
            else enclosingCallableId(outCpgId).orElse(enclosingNodeId(outCpgId, Set(IrEnum.BasicBlock)))
          for {
            writerId <- writer
            targetId <- writeTarget
          } {
            addEdge(edgeBuffer, writerId, targetId, IrEnum.Writes, props)
          }
        case "EVAL_TYPE" =>
          nodeById.get(outId).foreach { src =>
            val edgeType = src.nodeType match {
              case IrEnum.Field => IrEnum.FieldOfType
              case IrEnum.Parameter => IrEnum.Accepts
              case IrEnum.Result | IrEnum.Method | IrEnum.Function => IrEnum.Returns
              case _ => IrEnum.References
            }
            addEdge(edgeBuffer, outId, inId, edgeType, props)
          }
        case "CFG" | "CONDITION" =>
          addEdge(edgeBuffer, outId, inId, IrEnum.CfgNext, props)
        case "TRUE_BODY" =>
          addEdge(edgeBuffer, outId, inId, IrEnum.CfgTrue, props)
        case "FALSE_BODY" =>
          addEdge(edgeBuffer, outId, inId, IrEnum.CfgFalse, props)
        case "DOMINATE" | "POST_DOMINATE" | "PARAMETER_LINK" | "CDG" | "ARGUMENT" | "RECEIVER" =>
        case _ =>
      }
    }
  }

  graphNodes.foreach { n =>
    label(n) match {
      case "CALL" =>
        fastApiRouteFromCall(n).foreach { route =>
          enclosingNodeId(cpgId(n), Set(IrEnum.File)).foreach { fileId =>
            addEdge(
              edgeBuffer,
              fileId,
              route.handlerId,
              IrEnum.References,
              Map(
                "cpg_inferred" -> "fastapi.route",
                "cpg_call_node" -> route.callNodeId,
                "route_method" -> route.method,
                "route_path" -> route.path
              )
            )
            fastApiRoutesByHandler.getOrElseUpdate(route.handlerId, mutable.ArrayBuffer.empty) += route
          }
        }

        val calleeNames = typeNamesFrom(n, "methodFullName", "methodFullNameOption", "dispatchType", "name")
        for {
          srcId <- enclosingCallableId(cpgId(n))
          dst <- calleeNames.view.flatMap(lookupCallable).headOption
        } {
          addEdge(
            edgeBuffer,
            srcId,
            dst.id,
            IrEnum.Calls,
            Map("cpg_inferred" -> "CALL.methodFullName", "cpg_call_node" -> irId(n))
          )
        }

        enclosingCallableId(cpgId(n)).foreach { srcId =>
          constructorTypeCandidates(n).view.flatMap(lookupType).headOption.foreach { dst =>
            addEdge(
              edgeBuffer,
              srcId,
              dst.id,
              IrEnum.Instantiates,
              Map("cpg_inferred" -> "CALL.constructor", "cpg_call_node" -> irId(n))
            )
          }

          val operations = callOperationNames(n)
          if (operations.exists(op => op == "spawn" || op.endsWith(".spawn"))) {
            val targetId = calleeNames.view.flatMap(lookupCallable).headOption.map(_.id).getOrElse(irId(n))
            addEdge(
              edgeBuffer,
              srcId,
              targetId,
              IrEnum.Launches,
              Map("cpg_inferred" -> "CALL.spawn", "cpg_call_node" -> irId(n))
            )
          }
          if (operations.exists(op => op == "send" || op.endsWith(".send"))) {
            addEdge(
              edgeBuffer,
              srcId,
              callOperationTargetId(n),
              IrEnum.SendsTo,
              Map("cpg_inferred" -> "CALL.send", "cpg_call_node" -> irId(n))
            )
          }
          if (operations.exists(op => op == "recv" || op == "receive" || op.endsWith(".recv") || op.endsWith(".receive"))) {
            addEdge(
              edgeBuffer,
              srcId,
              callOperationTargetId(n),
              IrEnum.ReceivesFrom,
              Map("cpg_inferred" -> "CALL.recv", "cpg_call_node" -> irId(n))
            )
          }
        }

      case "IMPORT" | "IMPORTS" =>
        for {
          srcId <- enclosingNodeId(cpgId(n), Set(IrEnum.File)).orElse(enclosingNodeId(cpgId(n), Set(IrEnum.Package, IrEnum.Module)))
          dst <- importNameCandidates(n).view.flatMap(lookupImportTarget).headOption
        } {
          addEdge(
            edgeBuffer,
            srcId,
            dst.id,
            IrEnum.Imports,
            Map("cpg_inferred" -> "IMPORT.properties", "cpg_import_node" -> irId(n))
          )
        }

      case "TYPE_DECL" =>
        nodeByCpgId.get(cpgId(n)).foreach { src =>
          val inherited = typeNamesFrom(
            n,
            "inheritsFromTypeFullName",
            "inheritsFromTypeFullNameOption",
            "baseTypeFullName",
            "baseTypeFullNameOption",
            "baseTypeFullNames",
            "superClassFullName",
            "superClassFullNameOption",
            "implementedInterfaceFullName",
            "implementedInterfaceFullNames",
            "interfaceFullName",
            "interfaceFullNames"
          )
          inherited.zipWithIndex.foreach { case (targetName, idx) =>
            lookupType(targetName).foreach { dst =>
              val edgeType =
                if (dst.nodeType == IrEnum.Interface && src.nodeType != IrEnum.Interface) IrEnum.Implements
                else if (src.nodeType == IrEnum.Interface && dst.nodeType == IrEnum.Interface) IrEnum.Extends
                else if (idx > 0 && dst.nodeType == IrEnum.Interface) IrEnum.Implements
                else IrEnum.Extends
              addEdge(edgeBuffer, src.id, dst.id, edgeType, Map("cpg_inferred" -> "TYPE_DECL.inheritance_properties"))
            }
          }

          val aliases = typeNamesFrom(
            n,
            "aliasTypeFullName",
            "aliasTypeFullNameOption",
            "aliasedTypeFullName",
            "aliasedTypeFullNameOption"
          )
          aliases.view.flatMap(lookupType).headOption.foreach { dst =>
            addEdge(edgeBuffer, src.id, dst.id, IrEnum.Aliases, Map("cpg_inferred" -> "TYPE_DECL.alias_properties"))
          }
        }

      case "METHOD_PARAMETER_IN" =>
        nodeByCpgId.get(cpgId(n)).foreach { src =>
          val names = typeNamesFrom(n, "typeFullName", "typeFullNameOption", "dynamicTypeHintFullName", "dynamicTypeHintFullNameOption")
          names.view.flatMap(lookupType).headOption.foreach { dst =>
            addEdge(edgeBuffer, src.id, dst.id, IrEnum.Accepts, Map("cpg_inferred" -> "PARAMETER.typeFullName"))
          }
        }

      case "METHOD_RETURN" =>
        nodeByCpgId.get(cpgId(n)).foreach { src =>
          val names = typeNamesFrom(n, "typeFullName", "typeFullNameOption", "dynamicTypeHintFullName", "dynamicTypeHintFullNameOption")
          names.view.flatMap(lookupType).headOption.foreach { dst =>
            addEdge(edgeBuffer, src.id, dst.id, IrEnum.Returns, Map("cpg_inferred" -> "METHOD_RETURN.typeFullName"))
          }
        }

      case "METHOD" =>
        nodeByCpgId.get(cpgId(n)).foreach { methodNode =>
          val returnNames = typeNamesFrom(
            n,
            "methodReturnType",
            "methodReturnTypeOption",
            "returnType",
            "returnTypeFullName",
            "returnTypeFullNameOption",
            "typeFullName"
          )
          returnNames.view.flatMap(lookupType).headOption.foreach { dst =>
            val resultId = astChildNodes(cpgId(n))
              .flatMap(child => nodeByCpgId.get(cpgId(child)))
              .find(_.nodeType == IrEnum.Result)
              .map(_.id)
              .getOrElse(methodNode.id)
            addEdge(edgeBuffer, resultId, dst.id, IrEnum.Returns, Map("cpg_inferred" -> "METHOD.return_type_properties"))
          }

          val parameterTypes = typeNamesFrom(n, "parameterTypes", "parameterTypeFullNames", "parameterTypeFullName")
          if (parameterTypes.nonEmpty) {
            val params = astChildNodes(cpgId(n))
              .flatMap(child => nodeByCpgId.get(cpgId(child)))
              .filter(_.nodeType == IrEnum.Parameter)
            params.zip(parameterTypes).foreach { case (param, typeName) =>
              lookupType(typeName).foreach { dst =>
                addEdge(edgeBuffer, param.id, dst.id, IrEnum.Accepts, Map("cpg_inferred" -> "METHOD.parameterTypes"))
              }
            }
          }
        }

      case "MEMBER" =>
        nodeByCpgId.get(cpgId(n)).foreach { src =>
          val names = typeNamesFrom(n, "typeFullName", "typeFullNameOption", "dynamicTypeHintFullName", "dynamicTypeHintFullNameOption")
          names.view.flatMap(lookupType).headOption.foreach { dst =>
            addEdge(edgeBuffer, src.id, dst.id, IrEnum.FieldOfType, Map("cpg_inferred" -> "MEMBER.typeFullName"))
          }
        }

      case _ =>
    }
  }

  val fileDeclaredLabels = Set("TYPE_DECL", "METHOD")
  graphNodes.foreach { n =>
    val cpgLabel = label(n)
    if (fileDeclaredLabels.contains(cpgLabel)) {
      for {
        declared <- nodeByCpgId.get(cpgId(n))
        fileName = Reflect.str(n, "filename", "fileName")
        file <- fileCandidates(fileName).view.flatMap(fileByName.get).headOption
      } {
        addEdge(
          edgeBuffer,
          file.id,
          declared.id,
          IrEnum.Declares,
          Map("cpg_inferred" -> "node.filename", "cpg_filename" -> fileName)
        )
      }
    }
  }

  val seenExact = mutable.HashSet.empty[(String, String, Int)]
  val seenRoute = mutable.HashSet.empty[(String, String, Int, String, String)]
  val seenStrict = mutable.HashSet.empty[(String, Int)]
  val dedupedEdges = edgeBuffer.filter { e =>
    val exact = (e.sourceId, e.targetId, e.edgeType)
    val routeExact = (
      e.sourceId,
      e.targetId,
      e.edgeType,
      e.properties.getOrElse("route_method", ""),
      e.properties.getOrElse("route_path", "")
    )
    val strict = (e.sourceId, e.edgeType)
    if (e.properties.contains("route_path") && seenRoute.contains(routeExact)) false
    else if (!e.properties.contains("route_path") && seenExact.contains(exact)) false
    else if (Mapping.strictSourceOut(e.edgeType) && seenStrict.contains(strict)) false
    else {
      if (e.properties.contains("route_path")) seenRoute += routeExact
      else seenExact += exact
      if (Mapping.strictSourceOut(e.edgeType)) seenStrict += strict
      true
    }
  }.toVector

  val finalIrNodes = irNodes.map { node =>
    fastApiRoutesByHandler.get(node.id) match {
      case Some(routes) if routes.nonEmpty =>
        node.copy(properties = node.properties ++ Map(
          "fastapi_route_methods" -> routes.map(_.method).distinct.sorted.mkString(","),
          "fastapi_route_paths" -> routes.map(_.path).distinct.sorted.mkString(",")
        ))
      case _ => node
    }
  }

  val projectId = graphNodes.find(n => label(n) == "META_DATA").map(n => Reflect.str(n, "root")).getOrElse("")
  val durationMs = (System.nanoTime() - startNanos) / 1000000L
  val bytes = Encoder.analysisResult(
    projectId = projectId,
    language = language,
    analyzerVersion = "joern-v4-cpg-to-ir-v0.1",
    analyzedAtSeconds = System.currentTimeMillis() / 1000L,
    nodes = finalIrNodes,
    edges = dedupedEdges,
    durationMs = durationMs
  )
  Files.write(Paths.get(outPath), bytes)

  System.err.println(s"wrote ${bytes.length} bytes to ${outPath}")
  System.err.println(s"nodes=${finalIrNodes.size} edges=${dedupedEdges.size} edge_types=${dedupedEdges.map(_.edgeTypeName).toSet.size}")
  dedupedEdges.groupBy(_.edgeTypeName).toSeq.sortBy(_._1).foreach { case (name, xs) =>
    System.err.println(s"edge_type.${name}=${xs.size}")
  }
}
