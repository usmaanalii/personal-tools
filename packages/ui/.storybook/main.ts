import { fileURLToPath } from 'node:url'
import type { StorybookConfig } from '@storybook/react-vite'
import tailwindcss from '@tailwindcss/vite'
import { mergeConfig } from 'vite'

const embedded = process.env.STORYBOOK_EMBEDDED_IN_PROTOTYPE === '1'

const config: StorybookConfig = {
  stories: [
    '../src/**/*.stories.@(ts|tsx)',
    embedded && process.env.VITE_QURAN_COM_MUSHAF_PREVIEW !== 'true'
      ? './prototypes/!(quran-com-mushaf).mdx'
      : './prototypes/*.mdx',
    '../../../apps/prototype/*/*.stories.@(ts|tsx)',
    '../../../apps/prototype/src/features/**/*.stories.@(ts|tsx)',
  ],
  staticDirs: embedded
    ? []
    : [{ from: '../../../apps/prototype/public/qul', to: '/qul' }],
  framework: '@storybook/react-vite',
  addons: ['@storybook/addon-docs'],
  viteFinal: async (config) => {
    config.plugins = [...(config.plugins ?? []), tailwindcss()]
    config.define = {
      ...config.define,
      'import.meta.env.STORYBOOK_PROTOTYPE_BASE_URL': JSON.stringify(
        embedded ? '../' : 'https://usmaanalii.github.io/personal-tools/',
      ),
      'import.meta.env.STORYBOOK_QUL_ASSETS': JSON.stringify(
        embedded ? '../qul/' : './qul/',
      ),
    }
    return mergeConfig(config, {
      resolve: {
        alias: {
          '@prototype': fileURLToPath(
            new URL('../../../apps/prototype', import.meta.url),
          ),
        },
      },
    })
  },
}

export default config
