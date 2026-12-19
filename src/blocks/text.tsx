import type { CSSProperties, ReactNode } from 'react'
import { indent, jsxAttribute, jsxText } from '../codegen/jsx'
import type { BlockDefinition } from '../types/block'
import type { Props } from '../types/project'
import { readParagraphs, type Inline } from './richText'

const TAGS = ['p', 'h1', 'h2', 'h3'] as const
const ALIGNS = ['left', 'center', 'right']
const MARKS = [
  ['underline', 'u'],
  ['italic', 'em'],
  ['bold', 'strong'],
] as const

function read(props: Props) {
  const tag = TAGS.find((t) => t === props.style) ?? 'p'
  const style: CSSProperties = { whiteSpace: 'pre-wrap' }
  if (props.align !== 'left') {
    style.textAlign = String(props.align) as CSSProperties['textAlign']
  }
  if (/^#[0-9a-f]{6}$/i.test(String(props.color))) {
    style.color = String(props.color)
  }
  const paragraphs = readParagraphs(String(props.content), String(props.text))
  return { Tag: tag, style, paragraphs }
}

function renderInline(piece: Inline, key: number): ReactNode {
  if (piece === 'break') return <br key={key} />
  let node: ReactNode = piece.text
  for (const [mark, Element] of MARKS) {
    if (piece[mark]) node = <Element>{node}</Element>
  }
  if (piece.href) node = <a href={piece.href}>{node}</a>
  return <span key={key}>{node}</span>
}

function inlineCode(piece: Inline): string {
  if (piece === 'break') return '<br />'
  let code = jsxText(piece.text)
  for (const [mark, element] of MARKS) {
    if (piece[mark]) code = `<${element}>${code}</${element}>`
  }
  if (piece.href) code = `<a href=${jsxAttribute(piece.href)}>${code}</a>`
  return code
}

export const textBlock: BlockDefinition = {
  id: 'Text',
  name: 'Text',
  category: 'text',
  icon: '¶',
  accepts: [],
  props: {
    text: { type: 'text', label: 'Text', default: 'Some text' },
    content: { type: 'richtext', label: 'Text', default: '' },
    style: { type: 'select', label: 'Style', options: [...TAGS], default: 'p' },
    align: {
      type: 'select',
      label: 'Alignment',
      options: ALIGNS,
      default: 'left',
    },
    color: { type: 'color', label: 'Colour', default: '' },
  },
  render: (props) => {
    const { Tag, style, paragraphs } = read(props)
    return (
      <div style={style}>
        {paragraphs.map((paragraph, i) => (
          <Tag key={i}>
            {paragraph.length ? paragraph.map(renderInline) : <br />}
          </Tag>
        ))}
      </div>
    )
  },
  toCode: (props) => {
    const { Tag, style, paragraphs } = read(props)
    const css = Object.entries(style)
      .map(([name, value]) => `${name}: '${value}'`)
      .join(', ')
    const lines = paragraphs.map((paragraph) => {
      const inner = paragraph.map(inlineCode).join('') || '<br />'
      return indent(`<${Tag}>${inner}</${Tag}>`)
    })
    return [`<div style={{ ${css} }}>`, ...lines, '</div>'].join('\n')
  },
}
