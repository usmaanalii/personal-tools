import { fileURLToPath } from 'node:url'
import type { StorybookConfig } from '@storybook/react-vite'
import tailwindcss from '@tailwindcss/vite'
import { mergeConfig } from 'vite'
import { studyPassagesPlugin } from '../../../apps/prototype/scripts/study-passages-plugin'
import { generateDesignHistory } from './design-history/catalogue.mjs'

const embedded = process.env['STORYBOOK_EMBEDDED_IN_PROTOTYPE'] === '1'
const designHistory = generateDesignHistory(
  fileURLToPath(new URL('../../../', import.meta.url)),
  fileURLToPath(new URL('./.generated-design-history/', import.meta.url)),
  {
    preview:
      !embedded &&
      !process.env['CI'] &&
      process.env['STORYBOOK_DESIGN_HISTORY_PREVIEW'] === '1',
  },
)

const config: StorybookConfig = {
  storySorts: [
    {
      order: ['Prototypes', 'Themes', ['Foundations', 'Components']],
      method: 'alphabetical',
    },
  ],
  stories: [
    '../src/**/*.stories.@(ts|tsx)',
    './prototypes/*.mdx',
    '../../../apps/prototype/*/*.stories.@(ts|tsx)',
    '../../../apps/prototype/src/app/*.stories.@(ts|tsx)',
    '../../../apps/prototype/src/features/**/*.stories.@(ts|tsx)',
    ...designHistory,
  ],
  staticDirs: [
    { from: '../../../apps/prototype/public/fonts', to: '/fonts' },
    ...(embedded
      ? []
      : [
          {
            from: '../../../apps/prototype/public/qul-1405h',
            to: '/qul-1405h',
          },
        ]),
  ],
  framework: '@storybook/react-vite',
  addons: ['@storybook/addon-docs'],
  viteFinal: async (config) => {
    config.plugins = [
      ...(config.plugins ?? []),
      tailwindcss(),
      studyPassagesPlugin,
    ]
    config.define = {
      ...config.define,
      'import.meta.env.STORYBOOK_PROTOTYPE_BASE_URL': JSON.stringify(
        embedded ? '../' : 'https://usmaanalii.github.io/personal-tools/',
      ),
      'import.meta.env.STORYBOOK_QUL_ASSETS': JSON.stringify(
        embedded ? '../qul-1405h/' : './qul-1405h/',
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
