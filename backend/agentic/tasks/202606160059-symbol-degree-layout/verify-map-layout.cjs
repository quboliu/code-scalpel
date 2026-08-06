const apiBase = process.env.CS_API_URL || 'http://localhost:8080/api/v1'
const projectId = process.env.CS_PROJECT_ID || '971fb8c1-fad7-4a8a-b181-33132db7f064'

async function token() {
  if (process.env.CS_TOKEN) return process.env.CS_TOKEN
  const email = process.env.CS_EMAIL
  const password = process.env.CS_PASSWORD
  if (!email || !password) throw new Error('CS_TOKEN or CS_EMAIL/CS_PASSWORD is required')
  const res = await fetch(`${apiBase}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) throw new Error(`login failed: ${res.status}`)
  const json = await res.json()
  const t = json.token || json.data?.token
  if (!t) throw new Error('login response missing token')
  return t
}

function prop(feature, key) {
  return feature.properties ? feature.properties[key] : undefined
}

async function main() {
  const t = await token()
  const res = await fetch(`${apiBase}/projects/${projectId}/graph/map/geojson`, {
    headers: { Authorization: `Bearer ${t}` },
  })
  if (!res.ok) throw new Error(`geojson failed: ${res.status}`)
  const fc = await res.json()
  const features = Array.isArray(fc.features) ? fc.features : []
  const symbols = features.filter((f) => prop(f, 'kind') === 'symbol')
  const relEdges = features.filter((f) => prop(f, 'kind') === 'relEdge')
  const bundles = features.filter((f) => prop(f, 'kind') === 'bundle')

  const missing = symbols.filter((f) => !Number.isFinite(prop(f, 'degree')) || !Number.isFinite(prop(f, 'layoutRank')))
  const byFile = new Map()
  for (const f of symbols) {
    const file = String(prop(f, 'fileId') || '')
    if (!file) continue
    if (!byFile.has(file)) byFile.set(file, [])
    byFile.get(file).push(f)
  }

  const violations = []
  let filesWithDegreeSignal = 0
  let maxDegree = 0
  let maxDegreeSymbol = null
  for (const [file, list] of byFile) {
    list.sort((a, b) => prop(a, 'layoutRank') - prop(b, 'layoutRank'))
    const degrees = list.map((f) => prop(f, 'degree'))
    if (Math.max(...degrees) > Math.min(...degrees)) filesWithDegreeSignal++
    for (const f of list) {
      const degree = prop(f, 'degree')
      if (degree > maxDegree) {
        maxDegree = degree
        maxDegreeSymbol = {
          file,
          symbolId: prop(f, 'symbolId'),
          name: prop(f, 'name'),
          degree,
          layoutRank: prop(f, 'layoutRank'),
        }
      }
    }
    for (let i = 1; i < list.length; i++) {
      const prev = prop(list[i - 1], 'degree')
      const cur = prop(list[i], 'degree')
      if (prev < cur) {
        violations.push({
          file,
          prev: { symbolId: prop(list[i - 1], 'symbolId'), degree: prev, rank: prop(list[i - 1], 'layoutRank') },
          cur: { symbolId: prop(list[i], 'symbolId'), degree: cur, rank: prop(list[i], 'layoutRank') },
        })
        break
      }
    }
  }

  const summary = {
    projectId,
    features: features.length,
    symbols: symbols.length,
    relEdges: relEdges.length,
    bundles: bundles.length,
    filesWithSymbols: byFile.size,
    filesWithDegreeSignal,
    missingDegreeOrRank: missing.length,
    degreeRankViolations: violations.length,
    maxDegreeSymbol,
  }
  console.log(JSON.stringify(summary, null, 2))
  if (missing.length || violations.length) {
    console.error(JSON.stringify({ missing: missing.slice(0, 3).map((f) => f.id), violations: violations.slice(0, 3) }, null, 2))
    process.exit(1)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

