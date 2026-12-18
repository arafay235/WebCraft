import { indent } from '../codegen/jsx'
import type { BlockDefinition } from '../types/block'

export const rowBlock: BlockDefinition = {
  id: 'Row',
  name: 'Row',
  category: 'layout',
  icon: '▥',
  accepts: ['layout', 'text', 'media'],
  props: {
    gap: { type: 'number', label: 'Gap', default: 16 },
    align: {
      type: 'select',
      label: 'Align',
      options: ['flex-start', 'center', 'flex-end', 'stretch'],
      default: 'center',
    },
  },
  render: (props, children) => (
    <div
      style={{
        display: 'flex',
        gap: Number(props.gap),
        alignItems: String(props.align),
      }}
    >
      {children}
    </div>
  ),
  toCode: (props, children) => {
    const style = `{{ display: 'flex', gap: ${Number(props.gap)}, alignItems: ${JSON.stringify(props.align)} }}`
    if (children.length === 0) return `<div style=${style} />`
    return [`<div style=${style}>`, ...children.map(indent), '</div>'].join(
      '\n',
    )
  },
}
