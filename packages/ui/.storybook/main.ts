import type { StorybookConfig } from '@storybook/react-vite'
import tailwindcss from '@tailwindcss/vite'

const embedded = process.env.STORYBOOK_EMBEDDED_IN_PLAYGROUND === '1'

const config: StorybookConfig = {
  stories: [
    '../src/**/*.stories.@(ts|tsx)',
    '../../../apps/playground/src/app/**/*.stories.@(ts|tsx)',
    '../../../apps/playground/src/features/mushaf/**/*.stories.@(ts|tsx)',
    '../../../apps/playground/src/prototypes/quran/**/*.stories.@(ts|tsx)',
  ],
  staticDirs: embedded
    ? []
    : [{ from: '../../../apps/playground/public/qul', to: '/qul' }],
  framework: '@storybook/react-vite',
  addons: ['@storybook/addon-docs'],
  viteFinal: async (config) => {
    config.plugins = [...(config.plugins ?? []), tailwindcss()]
    config.define = {
      ...config.define,
      'import.meta.env.STORYBOOK_QUL_ASSETS': JSON.stringify(
        embedded ? '../qul/' : './qul/',
      ),
    }
    return config
  },
}

export default config
