import { type DefaultTreeAdapterTypes, parseFragment } from 'parse5'

const omittedTags = new Set(['script', 'style', 'sup', 'template'])

function getText(node: DefaultTreeAdapterTypes.ChildNode): string {
  if ('value' in node) return node.value
  if (!('tagName' in node) || omittedTags.has(node.tagName)) return ''
  if (node.tagName === 'br') return '\n'

  return node.childNodes.map(getText).join('')
}

export function readTranslationText(markup: string) {
  return parseFragment(markup).childNodes.map(getText).join('').trim()
}
