export type ContentOrigin = 'user' | 'ai-stream' | 'ai-final' | 'external'

export type ContentCommitMeta = {
  origin: ContentOrigin
  revision: number
}

export type SaveState = 'idle' | 'saving' | 'saved' | 'error' | 'load-error'
