import { indent } from '../codegen/jsx'
import type { BlockDefinition } from '../types/block'

/** The root of a page: its children stack from top to bottom. */
export const pageBlock: BlockDefinition = {
  id: 'Page',
  name: 'Page',
  category: 'layout',
  icon: '▤',
  accepts: ['layout', 'text', 'media'],
  props: {
    gap: { type: 'number', label: 'Space between blocks', default: 16 },
  },
  render: (props, children) => (
    <main
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: Number(props.gap),
      }}
    >
      {children}
    </main>
  ),
  toCode: (props, children) => {
    const style = `{{ display: 'flex', flexDirection: 'column', gap: ${Number(props.gap)} }}`
    if (children.length === 0) return `<main style=${style} />`
    return [`<main style=${style}>`, ...children.map(indent), '</main>'].join(
      '\n',
    )
  },
}
