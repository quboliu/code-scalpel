import { getAgentConfig } from '@/lib/agentConfig'

/* Model capability helpers for Studio (ADR-0006). The backend owns the rule:
   vision is available when the main model is multimodal or a dedicated vision aux
   model is configured and enabled. Studio reads /agent/config and never hardcodes it. */

export type StudioVisionCapability = {
  available: boolean
  source?: string
}

export async function fetchStudioVisionCapability(): Promise<StudioVisionCapability> {
  const cfg = (await getAgentConfig()) as Awaited<ReturnType<typeof getAgentConfig>> & {
    vision_available?: boolean
    vision_source?: string
  }
  return { available: !!cfg.vision_available, source: cfg.vision_source }
}

export const NO_VISION_NOTICE = '当前未配置视觉模型，图片无法解析和使用，已仅用文本 / 语义。'
