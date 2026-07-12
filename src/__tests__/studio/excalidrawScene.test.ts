/* D-7 守门单测：空白内容的外部更新必须产出空场景（清画布指令），
   非空坏内容仍返回 undefined（不误清），合法场景原样通过。 */

import { describe, it, expect } from 'vitest'
import { sceneForExcalidrawUpdate } from '@/components/studio/editors/excalidrawScene'

const noopWarn = () => {}
// convert 直通桩：单测无需真 excalidraw 依赖
const passthroughConvert = ((els: unknown) => els) as never

describe('sceneForExcalidrawUpdate', () => {
  it('空字符串 → 空场景（清画布指令，D-7 守门）', () => {
    const scene = sceneForExcalidrawUpdate('', true, passthroughConvert, noopWarn)
    expect(scene).toBeTruthy()
    expect(scene!.elements).toHaveLength(0)
  })

  it('纯空白 → 空场景', () => {
    const scene = sceneForExcalidrawUpdate('   \n\t ', false, passthroughConvert, noopWarn)
    expect(scene).toBeTruthy()
    expect(scene!.elements).toHaveLength(0)
  })

  it('非空但解析失败的坏内容 → undefined（不误清画布）', () => {
    expect(sceneForExcalidrawUpdate('{broken json', true, passthroughConvert, noopWarn)).toBeUndefined()
  })

  it('合法场景 → 元素原样通过', () => {
    const value = JSON.stringify({
      type: 'excalidraw',
      version: 2,
      elements: [{ id: 'a', type: 'rectangle', x: 0, y: 0, width: 10, height: 10 }],
      appState: { viewBackgroundColor: '#fff' },
    })
    const scene = sceneForExcalidrawUpdate(value, true, passthroughConvert, noopWarn)
    expect(scene).toBeTruthy()
    expect(scene!.elements).toHaveLength(1)
  })
})
