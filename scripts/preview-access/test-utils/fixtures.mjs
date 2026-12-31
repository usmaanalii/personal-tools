export const project =
  'https://vercel.com/usyyys-projects/personal-tools-preview'

export function preview(url, status = 'Ready') {
  return {
    user: { id: 35613825 },
    body: `| [personal-tools-preview](${project}) | ![${status}](https://vercel.com/static/status/ready.svg) [${status}](${project}/abc) | [Preview](${url}) | time |`,
  }
}

export function pull(number) {
  return {
    number,
    head: {
      sha: String(number).repeat(40),
      repo: { full_name: 'usmaanalii/personal-tools' },
    },
    user: { type: 'User' },
    author_association: 'OWNER',
  }
}
