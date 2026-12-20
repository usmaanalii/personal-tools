import { isDeepStrictEqual } from 'node:util'
import {
  isBundledAsset,
  isFunctionInput,
  readFunctionInventory,
} from './functions.mjs'
import {
  isColocatedFunctionTest,
  isVerificationDocumentation,
} from '../release-shared/verification-inputs.mjs'

const workspaceInputs = [
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  '.npmrc',
  '.nvmrc',
  '.github/workflows/deploy-pages.yml',
  '.github/actions/setup-release-node/action.yml',
]
const sharedBackendInputs = [
  'packages/api-contracts/',
  'scripts/pages-release/',
  'scripts/release-shared/',
]
const readerAssetInputs = ['apps/prototype/data/', 'apps/prototype/scripts/']
const generatorDependencyPaths = [
  'pnpm-lock.yaml',
  'apps/prototype/package.json',
]

export function canPublish({ selection, build, backend, required }) {
  return (
    selection === 'success' &&
    build === 'success' &&
    ((required === 'true' && backend === 'success') ||
      (required === 'false' && backend === 'skipped'))
  )
}

function isRuntimeInput(path) {
  return (
    !isVerificationDocumentation(path) &&
    !isColocatedFunctionTest(path) &&
    !path.startsWith('supabase/functions/tests/') &&
    !/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path) &&
    !/\.(?:md|mdx)$/i.test(path) &&
    path !== 'supabase/functions/vitest.config.ts'
  )
}

async function changedSinceVerified(environment, io) {
  try {
    const attempt = await io.latest(environment)
    if (attempt?.state === 'success' && /^[a-f0-9]{40}$/.test(attempt.sha)) {
      return { base: attempt.sha, paths: await io.changedSince(attempt.sha) }
    }
  } catch {
    // A missing or untrusted baseline must select the release.
  }
  return null
}

async function selectChangedFunctions({ base, paths }, current, revision, io) {
  const runtime = paths.filter(isRuntimeInput)
  if (!runtime.length) {
    return current.targets.filter((target) =>
      paths.some((path) => isBundledAsset(path, target)),
    )
  }

  const sharedBuild = runtime.some(
    (path) =>
      (workspaceInputs.includes(path) && path !== 'pnpm-lock.yaml') ||
      sharedBackendInputs.some((prefix) => path.startsWith(prefix)),
  )
  if (sharedBuild) return current.targets

  const dependencyPaths = runtime.filter((path) =>
    generatorDependencyPaths.includes(path),
  )
  let previous
  let generatorChanged

  try {
    previous = await readFunctionInventory(base, io)
    if (dependencyPaths.length) {
      const { generatorInputsChanged } = await import('./dependency-inputs.mjs')
      generatorChanged = await generatorInputsChanged({
        base,
        revision,
        paths: dependencyPaths,
        readAt: io.readAt,
      })
    }
  } catch {
    return current.targets
  }

  const shared = runtime.some((path) => {
    const [, directory] = /^supabase\/functions\/([^/]+)\//.exec(path) ?? []
    return (
      directory &&
      ![current, previous].some(
        ({ configured, files }) =>
          configured.includes(directory) ||
          files.includes(`supabase/functions/${directory}/index.ts`),
      )
    )
  })
  if (shared || !isDeepStrictEqual(current.settings, previous.settings)) {
    return current.targets
  }

  const readerAssetsChanged =
    generatorChanged ||
    runtime.some((path) =>
      readerAssetInputs.some((prefix) => path.startsWith(prefix)),
    )

  return current.targets.filter(
    (target) =>
      (readerAssetsChanged && target.slug === 'quran-reader') ||
      !isDeepStrictEqual(
        target.config,
        previous.targets.find(({ slug }) => slug === target.slug)?.config,
      ) ||
      runtime.some((path) => isFunctionInput(path, target)) ||
      paths.some((path) => isBundledAsset(path, target)),
  )
}

export async function selectRelease({ manual, forceBackend, revision }, io) {
  const [backend, pages] = await Promise.all([
    changedSinceVerified('supabase-production', io),
    changedSinceVerified('github-pages', io),
  ])
  const current = await readFunctionInventory(revision, io)
  const targets =
    !backend || (manual && forceBackend)
      ? current.targets
      : await selectChangedFunctions(backend, current, revision, io)
  const functions = targets.map(({ slug, config }) => ({
    slug,
    verifyJwt: config.verify_jwt ?? true,
  }))

  return {
    functions,
    pages:
      Boolean(manual) ||
      pages === null ||
      pages.paths
        .filter((path) => !isVerificationDocumentation(path))
        .some(
          (path) =>
            workspaceInputs.includes(path) ||
            path === '.github/workflows/pages-artifact.yml' ||
            [
              'apps/prototype/',
              'packages/api-contracts/',
              'packages/auth/',
              'packages/design-tokens/',
              'packages/ui/',
            ].some((prefix) => path.startsWith(prefix)),
        ),
  }
}
