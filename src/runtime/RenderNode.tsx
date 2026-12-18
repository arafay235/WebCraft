import { Fragment } from 'react'
import { getBlock, resolveProps } from '../blocks/registry'
import type { Node } from '../types/project'

export default function RenderNode({ node }: { node: Node }) {
  const block = getBlock(node.type)
  if (!block) return <span role="alert">Unknown block: {node.type}</span>

  const children = node.children?.map((child) => (
    <RenderNode key={child.id} node={child} />
  ))
  return (
    <Fragment>
      {block.render(resolveProps(block, node.props), children)}
    </Fragment>
  )
}
