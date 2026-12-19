// Formatted text is kept as the editor's JSON, never as HTML. Only the parts
// named here are read back, so a saved file cannot smuggle markup into a page.

export interface Run {
  text: string
  bold: boolean
  italic: boolean
  underline: boolean
  href: string | null
}

/** One piece of a paragraph: formatted text, or a line break. */
export type Inline = Run | 'break'
export type Paragraph = Inline[]

type Json = Record<string, unknown>

const list = (value: unknown): Json[] =>
  Array.isArray(value)
    ? value.filter((v): v is Json => typeof v === 'object' && v !== null)
    : []

/** Web and mail links only. Returns null for anything else. */
export function safeHref(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const href = value.trim()
  return /^(https?:\/\/|mailto:)\S+$/i.test(href) ? href : null
}

const plainRun = (text: string): Run => ({
  text,
  bold: false,
  italic: false,
  underline: false,
  href: null,
})

function readInline(node: Json): Inline | null {
  if (node.type === 'hardBreak') return 'break'
  if (node.type !== 'text' || typeof node.text !== 'string') return null
  const marks = list(node.marks)
  const has = (type: string) => marks.some((mark) => mark.type === type)
  const link = marks.find((mark) => mark.type === 'link')
  return {
    text: node.text,
    bold: has('bold'),
    italic: has('italic'),
    underline: has('underline'),
    href: safeHref((link?.attrs as Json | undefined)?.href),
  }
}

/** The paragraphs in `content`, falling back to plain text with newlines. */
export function readParagraphs(content: string, plain: string): Paragraph[] {
  if (content) {
    try {
      const doc = JSON.parse(content) as Json
      if (doc?.type === 'doc') {
        return list(doc.content).map((paragraph) =>
          list(paragraph.content)
            .map(readInline)
            .filter((piece) => piece !== null),
        )
      }
    } catch {
      // Not readable: show the plain text.
    }
  }
  return plain.split('\n').map((line) => (line ? [plainRun(line)] : []))
}

/** The same paragraphs in the editor's own shape. */
export function toEditorDoc(paragraphs: Paragraph[]) {
  return {
    type: 'doc',
    content: paragraphs.map((paragraph) => ({
      type: 'paragraph',
      content: paragraph.map((piece) => {
        if (piece === 'break') return { type: 'hardBreak' }
        const marks: { type: string; attrs?: { href: string } }[] = (
          ['bold', 'italic', 'underline'] as const
        )
          .filter((mark) => piece[mark])
          .map((type) => ({ type }))
        if (piece.href) {
          marks.push({ type: 'link', attrs: { href: piece.href } })
        }
        return { type: 'text', text: piece.text, marks }
      }),
    })),
  }
}
