import { jsxText } from '../codegen/jsx'
import type { BlockDefinition } from '../types/block'

export const textBlock: BlockDefinition = {
  id: 'Text',
  name: 'Text',
  category: 'text',
  icon: '¶',
  accepts: [],
  props: {
    text: { type: 'text', label: 'Text', default: 'Some text' },
  },
  render: (props) => <p>{String(props.text)}</p>,
  toCode: (props) => `<p>${jsxText(String(props.text))}</p>`,
}
