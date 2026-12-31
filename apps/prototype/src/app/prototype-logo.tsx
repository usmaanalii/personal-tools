import apiDocs from './logos/api-docs.svg'
import companion from './logos/companion.svg'
import connection from './logos/connection.svg'
import coverage from './logos/coverage.svg'
import digitalkhatt from './logos/digitalkhatt.svg'
import explorer from './logos/explorer.svg'
import home from './logos/home.svg'
import library from './logos/library.svg'
import listening from './logos/listening.svg'
import page from './logos/page.svg'
import qul from './logos/qul.svg'
import recitation from './logos/recitation.svg'
import storybook from './logos/storybook.svg'
import tilawa from './logos/tilawa.svg'
import translation from './logos/translation.svg'
import trial from './logos/trial.svg'
import vocabulary from './logos/vocabulary.svg'

const logos = {
  apiDocs,
  companion,
  connection,
  coverage,
  digitalkhatt,
  explorer,
  home,
  library,
  listening,
  page,
  qul,
  recitation,
  storybook,
  tilawa,
  translation,
  trial,
  vocabulary,
}

export function PrototypeLogo({
  name,
  className,
}: {
  readonly name: keyof typeof logos
  readonly className: string
}) {
  return <img alt="" src={logos[name]} className={className} />
}
