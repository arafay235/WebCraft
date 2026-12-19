import { cloneElement, Component, isValidElement, type ReactNode } from 'react'
import { getBlock, resolveProps } from '../blocks/registry'
import type { Node } from '../types/project'

interface Props {
  node: Node
  selectedId?: string | null
}

/** Shows a small marker in place of a block that throws while rendering. */
class NodeBoundary extends Component<
  { node: Node; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  // Try again once the block has changed.
  componentDidUpdate(previous: { node: Node }) {
    if (this.state.failed && previous.node !== this.props.node) {
      this.setState({ failed: false })
    }
  }

  render() {
    const { node, children } = this.props
    if (!this.state.failed) return children
    return (
      <span className="broken-block" role="alert" data-node-id={node.id}>
        ⚠ {node.type} could not be shown
      </span>
    )
  }
}

function NodeContent({ node, selectedId }: Props) {
  const block = getBlock(node.type)
  if (!block) {
    return (
      <span className="broken-block" role="alert" data-node-id={node.id}>
        Unknown block: {node.type}
      </span>
    )
  }

  const children = node.children?.map((child) => (
    <RenderNode key={child.id} node={child} selectedId={selectedId} />
  ))
  const element = block.render(resolveProps(block, node.props), children)
  if (!isValidElement(element)) return element
  // Tag the block's own element, so no wrapper changes the page's layout.
  return cloneElement(element, {
    'data-node-id': node.id,
    'data-selected': node.id === selectedId || undefined,
  } as object)
}

export default function RenderNode({ node, selectedId }: Props) {
  return (
    <NodeBoundary node={node}>
      <NodeContent node={node} selectedId={selectedId} />
    </NodeBoundary>
  )
}
