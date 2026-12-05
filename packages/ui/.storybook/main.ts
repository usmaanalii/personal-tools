import type { StorybookConfig } from '@storybook/react-vite'
import tailwindcss from '@tailwindcss/vite'

const config: StorybookConfig = {
  stories: [
    '../src/**/*.stories.@(ts|tsx)',
    '../../../apps/playground/src/app/**/*.stories.@(ts|tsx)',
    '../../../apps/playground/src/prototypes/quran/**/*.stories.@(ts|tsx)',
  ],
  framework: '@storybook/react-vite',
  addons: [],
  viteFinal: async (config) => {
    config.plugins = [...(config.plugins ?? []), tailwindcss()]
    return config
  },
}

export default config
