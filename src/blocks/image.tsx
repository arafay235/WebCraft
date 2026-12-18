import { jsxAttribute } from '../codegen/jsx'
import type { BlockDefinition } from '../types/block'

export const imageBlock: BlockDefinition = {
  id: 'Image',
  name: 'Image',
  category: 'media',
  icon: '▣',
  accepts: [],
  props: {
    src: { type: 'text', label: 'Image address', default: '' },
    alt: { type: 'text', label: 'Description', default: '' },
    width: { type: 'number', label: 'Width', default: 160 },
  },
  render: (props) => (
    <img
      src={String(props.src)}
      alt={String(props.alt)}
      width={Number(props.width)}
    />
  ),
  toCode: (props) =>
    `<img src=${jsxAttribute(String(props.src))} alt=${jsxAttribute(String(props.alt))} width={${Number(props.width)}} />`,
}
