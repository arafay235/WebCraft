import type { Project } from '../types/project'

/** Hard-coded tree shown until the project store exists. */
export const sampleProject: Project = {
  version: 1,
  name: 'My first site',
  state: [],
  pages: [
    {
      id: 'home',
      root: {
        id: 'n1',
        type: 'Row',
        props: { gap: 16 },
        children: [
          {
            id: 'n2',
            type: 'Image',
            props: {
              src: `${import.meta.env.BASE_URL}favicon.svg`,
              alt: 'Sample picture',
              width: 64,
            },
          },
          { id: 'n3', type: 'Text', props: { text: 'Hello, world' } },
        ],
      },
    },
  ],
}
