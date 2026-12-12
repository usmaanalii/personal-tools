import './styles.css'
import type { Preview } from '@storybook/react-vite'

const preview: Preview = {
  parameters: {
    layout: 'centered',
    options: {
      storySort: {
        order: ['Prototypes', 'Themes', ['Foundations', 'Components']],
        method: 'alphabetical',
      },
    },
  },
}

export default preview
