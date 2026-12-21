import type { Channel } from './companionMesh.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'
export type RigKind = 'serendipity' | 'sabrina' | 'player'

export function rigPalette(kind: RigKind, look: PlayerAppearance): Record<Channel, string> {
  const iris = { dark: '#25222e', brown: '#825435', blue: '#4588cb', green: '#42936e', violet: '#8966c9' }
  return {
    skin: look.skin, hair: look.hair, outfit: look.outfit, gloves: look.gloves,
    accent: kind === 'sabrina' ? '#e8bf79' : kind === 'serendipity' ? '#49dbc8' : '#d8c49a',
    white: '#f6eee5', dark: '#25222e', iris: iris[look.head?.iris ?? 'dark'], lip: kind === 'sabrina' ? '#a72e46' : '#a96567',
    bottom: '#25222e', footwear: look.gloves, headwear: look.outfit,
  }
}

