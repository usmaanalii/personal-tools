import { isDeepStrictEqual } from 'node:util'
import { isPrototypeTestSpec } from '../release-shared/prototype-tests.mjs'
import {
  isBundledAsset,
  isFunctionInput,
  readFunctionInventory,
} from './functions.mjs'
import {
  isApiDocsInput,
  isFunctionRuntimeInput,
  isVerificationDocumentation,
} from '../release-shared/verification-inputs.mjs'

const workspaceInputs = [
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  '.npmrc',
  '.nvmrc',
  '.github/workflows/deploy-pages.yml',
  '.github/workflows/pages-verification.yml',
  '.github/workflows/pages-production.yml',
  '.github/actions/setup-release-node/action.yml',
]
const sharedBackendInputs = [
  'packages/api-contracts/',
  'scripts/pages-release/',
  'scripts/release-shared/',
]

export function canPublish({ selection, build, backend, required }) {
  return (
    selection === 'success' &&
    build === 'success' &&
    ((required === 'true' && backend === 'success') ||
      (required === 'false' && backend === 'skipped'))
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

async function selectChangedFunctions({ base, paths }, current, io) {
  const runtime = paths.filter(isFunctionRuntimeInput)
  if (!runtime.length) {
    return current.targets.filter((target) =>
      paths.some((path) => isBundledAsset(path, target)),
    )
  }

  const sharedBuild = runtime.some(
    (path) =>
      (workspaceInputs.includes(path) && path !== 'pnpm-lock.yaml') ||
      (path !== 'scripts/release-shared/prototype-tests.mjs' &&
        sharedBackendInputs.some((prefix) => path.startsWith(prefix))),
  )
  if (sharedBuild) return current.targets

  const generatorChanged =
    runtime.includes('pnpm-lock.yaml') ||
    runtime.includes('supabase/functions/package.json')

  let previous

  try {
    previous = await readFunctionInventory(base, io)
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

  return current.targets.filter(
    (target) =>
      (generatorChanged && target.slug === 'quran-reader') ||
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
      : await selectChangedFunctions(backend, current, io)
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
        .filter(
          (path) =>
            !isVerificationDocumentation(path) && !isPrototypeTestSpec(path),
        )
        .some(
          (path) =>
            workspaceInputs.includes(path) ||
            isApiDocsInput(path) ||
            path === '.github/workflows/pages-artifact.yml' ||
            path === '.github/workflows/pages-hosted.yml' ||
            [
              'apps/prototype/',
              'scripts/pages-preview/',
              'packages/api-contracts/',
              'packages/auth/',
              'packages/design-tokens/',
              'packages/ui/',
            ].some((prefix) => path.startsWith(prefix)),
        ),
  }
}
