import type { Project } from '../types/project'

/** The starting project, used when nothing has been saved yet. */
export const sampleProject: Project = {
  version: 1,
  name: 'My first site',
  state: [],
  pages: [
    {
      id: 'home',
      root: {
        id: 'n0',
        type: 'Page',
        props: {},
        children: [
          {
            id: 'n1',
            type: 'Row',
            props: { gap: 16 },
            children: [
              {
                id: 'n2',
                type: 'Image',
                props: {
                  src: `${import.meta.env.BASE_URL}favicon.png`,
                  alt: 'Sample picture',
                  width: 64,
                },
              },
              { id: 'n3', type: 'Text', props: { text: 'Hello, world' } },
            ],
          },
        ],
      },
    },
  ],
}
