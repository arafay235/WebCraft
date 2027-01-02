export type Kind =
  | "If"
  | "Repeat"
  | "WhenClicked"
  | "MakeVariable"
  | "SetVariable"
  | "ShowVariable"
  | "Page"
  | "Section"
  | "Row"
  | "Column"
  | "Grid"
  | "Card"
  | "Spacer"
  | "Text"
  | "Heading"
  | "Paragraph"
  | "List"
  | "Link"
  | "Button"
  | "Image"
  | "Video"
  | "Icon"
  | "EmbedMap"
  | "Colour"
  | "Font"
  | "Size"
  | "Spacing"
  | "Border"
  | "Shadow"
  | "Hover";
export type Category =
  "Layout" | "Text" | "Media" | "Style" | "Events" | "Logic" | "State";
export type Props = Record<string, string | number>;
export interface Node {
  id: string;
  type: Kind;
  parent: string | null;
  children: string[];
  props: Props;
}
export interface Project {
  version: 2;
  pages: { id: string; name: string; root: string }[];
  navigation: boolean;
  name: string;
  root: string;
  nodes: Record<string, Node>;
}
export interface BlockDefinition {
  category: Category;
  container: boolean;
  hint: string;
  icon: string;
  accepts: Category[];
  defaults: Props;
  render: (props: Props) => HTMLElement;
  toCode: (props: Props, children?: string) => string;
}
export type Action =
  | { type: "switchPage"; id: string }
  | { type: "duplicatePage" | "addPage" | "renamePage"; name: string }
  | { type: "makeHome" | "deletePage" }
  | { type: "navigation"; value: boolean }
  | { type: "import"; project: Project; selected?: string }
  | {
      type: "add";
      kind: Kind;
      parent: string;
      index?: number;
      src?: string;
      alt?: string;
    }
  | {
      type: "setMedia";
      id: string;
      kind: "Image" | "Video";
      src: string;
      alt: string;
    }
  | { type: "move"; id: string; parent: string; index?: number }
  | { type: "delete"; id: string }
  | { type: "setProp"; id: string; key: string; value: string | number }
  | { type: "undo" | "redo" | "rename" | "select"; value?: string };
