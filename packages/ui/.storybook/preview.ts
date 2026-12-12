import './styles.css'
import type { Preview } from '@storybook/react-vite'

const preview: Preview = {
  parameters: {
    layout: 'centered',
    options: {
      storySort: {
        order: ['Prototypes', 'Components'],
        method: 'alphabetical',
      },
    },
  },
}

export default preview
