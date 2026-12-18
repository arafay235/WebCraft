export type PropValue = string | number | boolean

export type Props = Record<string, PropValue>

export interface Node {
  id: string
  /** The `id` of a BlockDefinition. */
  type: string
  props: Props
  children?: Node[]
}

export interface Page {
  id: string
  root: Node
}

export interface StateVariable {
  name: string
  initial: PropValue
}

export interface Project {
  version: 1
  name: string
  pages: Page[]
  state: StateVariable[]
}
