import type { Node, Project, Props, StateVariable } from '../../types/project'

export interface FlatNode {
  id: string
  type: string
  props: Props
  parentId: string | null
  childIds: string[]
}

/** The project as the store holds it: every node in one map, by id. */
export interface FlatProject {
  version: 1
  name: string
  state: StateVariable[]
  pages: { id: string; rootId: string }[]
  nodes: Record<string, FlatNode>
}

export function flatten(project: Project): FlatProject {
  const nodes: Record<string, FlatNode> = {}
  const visit = (node: Node, parentId: string | null): string => {
    nodes[node.id] = {
      id: node.id,
      type: node.type,
      props: { ...node.props },
      parentId,
      childIds: (node.children ?? []).map((child) => visit(child, node.id)),
    }
    return node.id
  }
  return {
    version: project.version,
    name: project.name,
    state: project.state,
    pages: project.pages.map((page) => ({
      id: page.id,
      rootId: visit(page.root, null),
    })),
    nodes,
  }
}

export function nestNode(nodes: FlatProject['nodes'], id: string): Node {
  const { type, props, childIds } = nodes[id]
  const node: Node = { id, type, props }
  if (childIds.length > 0) {
    node.children = childIds.map((childId) => nestNode(nodes, childId))
  }
  return node
}

export function nest(doc: FlatProject): Project {
  return {
    version: doc.version,
    name: doc.name,
    state: doc.state,
    pages: doc.pages.map((page) => ({
      id: page.id,
      root: nestNode(doc.nodes, page.rootId),
    })),
  }
}
