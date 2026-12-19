import type { ReactNode } from 'react'
import type { Props } from './project'

export type BlockCategory = 'layout' | 'text' | 'media'

export type PropSpec =
  | { type: 'text'; label: string; default: string }
  | { type: 'richtext'; label: string; default: string }
  | { type: 'color'; label: string; default: string }
  | { type: 'number'; label: string; default: number }
  | { type: 'select'; label: string; options: string[]; default: string }

export interface BlockDefinition {
  id: string
  name: string
  category: BlockCategory
  icon: string
  /** Categories this block can hold. Empty for elements. */
  accepts: BlockCategory[]
  props: Record<string, PropSpec>
  /** Used by the preview. */
  render: (props: Props, children: ReactNode) => ReactNode
  /** Used by export. `children` holds each child's JSX, already generated. */
  toCode: (props: Props, children: string[]) => string
}
