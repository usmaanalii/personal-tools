import {
  isVerificationDocumentation,
  verificationPlan,
} from '../release-shared/verification-inputs.mjs'

export function selectProjects(projects, paths) {
  if (!paths) return projects
  const inputs = paths.filter((path) => !isVerificationDocumentation(path))
  const global = [
    'package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    'biome.json',
    '.nvmrc',
    '.npmrc',
    '.vercelignore',
  ]
  if (
    inputs.some(
      (path) =>
        global.includes(path) ||
        path.startsWith('.github/') ||
        path.startsWith('scripts/release-shared/') ||
        path.startsWith('scripts/releases/'),
    )
  )
    return projects
  return projects.filter((project) =>
    inputs.some((path) =>
      project.affected.some((prefix) => path.startsWith(prefix)),
    ),
  )
}

export function selectProjectWork(project, { verification, production }) {
  const affectsProject = (paths) =>
    project.key === 'next'
      ? verificationPlan(paths).tasks.has('next')
      : selectProjects([project], paths).length > 0

  const release = production !== undefined && affectsProject(production)

  return { quality: release || affectsProject(verification), release }
}
