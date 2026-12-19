import { jsxAttribute } from '../codegen/jsx'
import type { BlockDefinition } from '../types/block'
import type { Props } from '../types/project'

/** Shown until a picture is chosen, so the block is never invisible. */
export const NO_PICTURE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><rect width="160" height="100" fill="#e6e9ef"/><text x="80" y="54" font-family="sans-serif" font-size="12" text-anchor="middle" fill="#596275">No picture yet</text></svg>',
)}`

const source = (props: Props) => String(props.src) || NO_PICTURE

export const imageBlock: BlockDefinition = {
  id: 'Image',
  name: 'Image',
  category: 'media',
  icon: '▣',
  accepts: [],
  props: {
    src: { type: 'text', label: 'Picture address', default: '' },
    alt: { type: 'text', label: 'Description', default: '' },
    width: { type: 'number', label: 'Width', default: 160 },
  },
  render: (props) => (
    <img
      src={source(props)}
      alt={String(props.alt)}
      width={Number(props.width)}
      style={{ maxWidth: '100%' }}
    />
  ),
  toCode: (props) =>
    `<img src=${jsxAttribute(source(props))} alt=${jsxAttribute(String(props.alt))} width={${Number(props.width)}} style={{ maxWidth: '100%' }} />`,
}
