import type { BlockDefinition } from '../types/block'
import type { Props } from '../types/project'
import { imageBlock } from './image'
import { rowBlock } from './row'
import { textBlock } from './text'

const blocks = new Map(
  [rowBlock, textBlock, imageBlock].map((block) => [block.id, block]),
)

export const blockTypes = [...blocks.keys()]

export function getBlock(type: string): BlockDefinition | undefined {
  return blocks.get(type)
}

/** A node's props, with the block's defaults filled in for any that are missing. */
export function resolveProps(block: BlockDefinition, props: Props): Props {
  const defaults = Object.fromEntries(
    Object.entries(block.props).map(([name, spec]) => [name, spec.default]),
  )
  return { ...defaults, ...props }
}
