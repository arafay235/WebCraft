import { getBlock, resolveProps } from '../blocks/registry'
import type { Node } from '../types/project'

export function nodeToCode(node: Node): string {
  const block = getBlock(node.type)
  if (!block) throw new Error(`Unknown block type: ${node.type}`)

  const children = (node.children ?? []).map(nodeToCode)
  return block.toCode(resolveProps(block, node.props), children)
}
