const { withPage } = require('../../../.agents/skills/frontend-verify/verify.cjs')

const projectId = process.env.CS_PROJECT_ID || '971fb8c1-fad7-4a8a-b181-33132db7f064'
const shot = process.env.CS_SHOT || '/tmp/symbol-degree-layout.png'

withPage(async (page, ctx) => {
  await ctx.goto(`/codesets/${projectId}/graph`, 5000)
  await page.waitForFunction(() => {
    const map = window.__csmap
    return map && map.isStyleLoaded && map.isStyleLoaded() && map.getLayer && map.getLayer('symbol')
  }, { timeout: 45000 })
  await page.waitForFunction(() => {
    const canvas = document.querySelector('.maplibregl-canvas')
    return canvas && canvas.clientWidth > 500 && canvas.clientHeight > 300
  }, { timeout: 15000 })
  await ctx.sleep(2500)

  const metrics = await page.evaluate(() => {
    const map = window.__csmap
    const canvas = document.querySelector('.maplibregl-canvas')
    const source = map.getSource('map')
    const raw = source?._data || map.getStyle()?.sources?.map?.data
    const features = Array.isArray(raw?.features) ? raw.features : map.querySourceFeatures('map')
    const symbols = features.filter((f) => f.properties?.kind === 'symbol')
    const relEdges = features.filter((f) => f.properties?.kind === 'relEdge')
    const bundles = features.filter((f) => f.properties?.kind === 'bundle')
    const symbolsWithDegree = symbols.filter((f) => Number.isFinite(f.properties?.degree) && Number.isFinite(f.properties?.layoutRank))
    const renderedSymbols = map.queryRenderedFeatures(undefined, { layers: ['symbol'] }).length
    const maxSymbol = symbols.reduce((best, f) => {
      const degree = Number(f.properties?.degree || 0)
      if (!best || degree > Number(best.properties?.degree || 0)) return f
      return best
    }, null)
    return {
      href: location.href,
      zoom: map.getZoom(),
      canvas: { width: canvas?.clientWidth || 0, height: canvas?.clientHeight || 0 },
      styleLoaded: map.isStyleLoaded(),
      hasSymbolLayer: Boolean(map.getLayer('symbol')),
      sourceFeatures: features.length,
      symbols: symbols.length,
      symbolsWithDegree: symbolsWithDegree.length,
      relEdges: relEdges.length,
      bundles: bundles.length,
      renderedSymbols,
      maxSymbol: maxSymbol ? {
        id: maxSymbol.properties?.symbolId,
        name: maxSymbol.properties?.name,
        degree: maxSymbol.properties?.degree,
        layoutRank: maxSymbol.properties?.layoutRank,
        coordinates: maxSymbol.geometry?.coordinates,
      } : null,
    }
  })
  console.log('FRONTEND_SMOKE', JSON.stringify(metrics, null, 2))
  if (!metrics.styleLoaded || !metrics.hasSymbolLayer || metrics.symbols === 0 || metrics.symbolsWithDegree !== metrics.symbols) {
    throw new Error(`map smoke failed: ${JSON.stringify(metrics)}`)
  }
  if (Array.isArray(metrics.maxSymbol?.coordinates)) {
    await page.evaluate((coord) => {
      window.__csmap.jumpTo({ center: coord, zoom: 12 })
    }, metrics.maxSymbol.coordinates)
    await ctx.sleep(1800)
  }
  const zoomed = await page.evaluate(() => {
    const map = window.__csmap
    return {
      zoom: map.getZoom(),
      renderedSymbols: map.queryRenderedFeatures(undefined, { layers: ['symbol'] }).length,
      renderedBundles: map.queryRenderedFeatures(undefined, { layers: ['bundle'] }).length,
    }
  })
  console.log('FRONTEND_ZOOMED', JSON.stringify(zoomed, null, 2))
  if (zoomed.renderedSymbols === 0) {
    throw new Error(`symbol layer did not render after zoom: ${JSON.stringify(zoomed)}`)
  }
  await ctx.shot(shot)
})
