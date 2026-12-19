import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useEffect, useState } from 'react'
import { readParagraphs, safeHref, toEditorDoc } from '../blocks/richText'

interface Props {
  content: string
  plain: string
  onChange: (content: string) => void
}

const extensions = [
  StarterKit.configure({
    blockquote: false,
    bulletList: false,
    code: false,
    codeBlock: false,
    heading: false,
    horizontalRule: false,
    listItem: false,
    listKeymap: false,
    orderedList: false,
    strike: false,
    trailingNode: false,
    // Undo belongs to the project store, so one history covers everything.
    undoRedo: false,
    link: { openOnClick: false },
  }),
]

const MARKS = [
  ['bold', 'B', 'Bold (Ctrl+B)'],
  ['italic', 'I', 'Italic (Ctrl+I)'],
  ['underline', 'U', 'Underline (Ctrl+U)'],
] as const

export default function RichTextEditor({ content, plain, onChange }: Props) {
  const editor = useEditor({
    extensions,
    content: toEditorDoc(readParagraphs(content, plain)),
    editorProps: { attributes: { 'aria-label': 'Text', role: 'textbox' } },
    onUpdate: ({ editor }) => onChange(JSON.stringify(editor.getJSON())),
  })
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      underline: editor.isActive('underline'),
      link: editor.isActive('link'),
    }),
  })
  const [link, setLink] = useState<string | null>(null)
  const [linkError, setLinkError] = useState(false)

  // Follow changes made elsewhere, such as undo.
  useEffect(() => {
    const wanted = readParagraphs(content, plain)
    const shown = readParagraphs(JSON.stringify(editor.getJSON()), '')
    if (JSON.stringify(wanted) !== JSON.stringify(shown)) {
      editor.commands.setContent(toEditorDoc(wanted), { emitUpdate: false })
    }
  }, [editor, content, plain])

  const applyLink = () => {
    const typed = link?.trim() ?? ''
    const chain = editor.chain().focus().extendMarkRange('link')
    if (!typed) chain.unsetLink().run()
    else {
      const full = /^[a-z]+:/i.test(typed) ? typed : `https://${typed}`
      const href = safeHref(full)
      if (!href) return setLinkError(true)
      chain.setLink({ href }).run()
    }
    setLink(null)
    setLinkError(false)
  }

  const toggle = (mark: (typeof MARKS)[number][0]) =>
    editor.chain().focus().toggleMark(mark).run()

  return (
    <div className="rich-text">
      <div className="button-row">
        {MARKS.map(([mark, label, title]) => (
          <button
            key={mark}
            className={`mark-${mark}`}
            title={title}
            aria-label={title}
            aria-pressed={active[mark]}
            onClick={() => toggle(mark)}
          >
            {label}
          </button>
        ))}
        <button
          aria-pressed={active.link}
          onClick={() =>
            setLink(String(editor.getAttributes('link').href ?? ''))
          }
        >
          Link
        </button>
      </div>
      {link !== null && (
        <form
          className="button-row"
          onSubmit={(event) => {
            event.preventDefault()
            applyLink()
          }}
        >
          <input
            autoFocus
            aria-label="Link address"
            placeholder="example.com (empty removes)"
            value={link}
            onChange={(event) => setLink(event.target.value)}
          />
          <button type="submit">Apply</button>
        </form>
      )}
      {linkError && (
        <p className="field-error" role="alert">
          Links must start with http, https or mailto.
        </p>
      )}
      <EditorContent editor={editor} />
      <p className="note">
        Select words, then format them. Enter starts a paragraph, Shift+Enter a
        new line.
      </p>
    </div>
  )
}
