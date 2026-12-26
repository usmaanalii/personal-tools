import {
  isVerificationDocumentation,
  verificationPlan,
} from '../release-shared/verification-inputs.mjs'

const workspaceFiles = new Set([
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'biome.json',
  '.nvmrc',
  '.npmrc',
  '.vercelignore',
])

function affectsProject(project, paths) {
  if (!paths) return true

  if (project.key === 'next') return verificationPlan(paths).tasks.has('next')

  const prefixes = [
    '.github/',
    'scripts/release-shared/',
    'scripts/releases/',
    ...project.affected,
  ]

  return paths.some(
    (path) =>
      !isVerificationDocumentation(path) &&
      (workspaceFiles.has(path) ||
        prefixes.some((prefix) => path.startsWith(prefix))),
  )
}

export function selectProjectWork(project, { verification, production }) {
  const release =
    production !== undefined && affectsProject(project, production)

  return { quality: release || affectsProject(project, verification), release }
}
