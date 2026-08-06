import io.shiftleft.semanticcpg.language._
import scala.collection.mutable
import scala.jdk.CollectionConverters._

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

  def int(obj: Any, names: String*): Int =
    first(obj, names: _*).flatMap(v => scala.util.Try(asString(v).toInt).toOption).getOrElse(0)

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

@main def main(cpgPath: String): Unit = {
  val loadedCpg = importCpg(cpgPath, "inspect-fastapi-" + System.currentTimeMillis().toString, false).getOrElse(cpg)
  val graph = loadedCpg.graph
  val graphNodes = Reflect.first(graph, "allNodes", "nodes").map(Reflect.iter).getOrElse(Iterator.empty).toVector
  val graphEdges = Reflect.first(graph, "allEdges", "edges").map(Reflect.iter).getOrElse(Iterator.empty).toVector

  def label(obj: Any): String = Reflect.str(obj, "label")
  def cpgId(obj: Any): Long = Reflect.str(obj, "id").toLong

  val rawById = graphNodes.map(n => cpgId(n) -> n).toMap
  val astParent = mutable.Map.empty[Long, Long]
  val astChildren = mutable.Map.empty[Long, mutable.ArrayBuffer[Long]]
  graphEdges.foreach { edge =>
    if (label(edge) == "AST") {
      for {
        out <- Reflect.first(edge, "outNode", "src")
        in <- Reflect.first(edge, "inNode", "dst")
      } {
        val outId = cpgId(out)
        val inId = cpgId(in)
        astParent(inId) = outId
        astChildren.getOrElseUpdate(outId, mutable.ArrayBuffer.empty) += inId
      }
    }
  }

  def describe(nodeId: Long): String = rawById.get(nodeId).map { n =>
    val code = Reflect.str(n, "code").replace("\n", "\\n")
    s"${nodeId} ${label(n)} name=${Reflect.str(n, "name")} methodFullName=${Reflect.str(n, "methodFullName")} line=${Reflect.int(n, "lineNumber")} code=${code}"
  }.getOrElse(nodeId.toString)

  println("== ROUTE-LIKE CALLS ==")
  graphNodes.filter(n => label(n) == "CALL").foreach { n =>
    val name = Reflect.str(n, "name")
    val methodFullName = Reflect.str(n, "methodFullName", "methodFullNameOption")
    val code = Reflect.str(n, "code")
    val routeLike =
      Set("get", "post", "put", "delete", "patch", "options", "head").contains(name) ||
        Set("get", "post", "put", "delete", "patch", "options", "head").exists(m => code.contains("." + m + "("))
    if (routeLike) {
      println(describe(cpgId(n)))
      println("  parents:")
      var cur = astParent.get(cpgId(n))
      var guard = 0
      while (cur.nonEmpty && guard < 8) {
        println("    " + describe(cur.get))
        cur = astParent.get(cur.get)
        guard += 1
      }
      println("  children:")
      astChildren.get(cpgId(n)).toSeq.flatten.foreach(childId => println("    " + describe(childId)))
    }
  }

  println("== METHODS ==")
  graphNodes.filter(n => label(n) == "METHOD").foreach { n =>
    println(describe(cpgId(n)))
    println("  direct children:")
    astChildren.get(cpgId(n)).toSeq.flatten.foreach(childId => println("    " + describe(childId)))
  }
}
