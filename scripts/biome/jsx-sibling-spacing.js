import {
  ast,
  createMutation,
  factory,
  nodeKinds,
  defineRule,
  registerDiagnostic,
} from '@biomejs/runtime/plugin'

function isComment(child) {
  return child.kind === 'JSX_EXPRESSION_CHILD' && !child.expression
}

function isInlineText(child) {
  if (child.kind === 'JSX_TEXT')
    return /[^ \t\r\n]/.test(child.text) || !child.text.includes('\n')

  return (
    child.kind === 'JSX_EXPRESSION_CHILD' &&
    child.expression?.kind === 'JS_STRING_LITERAL_EXPRESSION' &&
    /^['"]\s*['"]$/.test(child.expression.text)
  )
}

const jsx = nodeKinds('JSX_ELEMENT', 'JSX_CHILD_LIST')

export const jsxSiblingSpacing = defineRule({
  query: ast('JS_MODULE', 'JS_SCRIPT'),
  run(root) {
    root.walk(jsx, checkSpacing)
  },
})

function checkSpacing(list) {
  if (list.kind === 'JSX_ELEMENT') {
    return !['pre', 'textarea'].includes(list.openingElement.name.text)
  }

  const children = [...list.children()]

  if (children.some(isInlineText)) return

  children.forEach((child, index) => {
    if (child.kind !== 'JSX_TEXT' || !/^[ \t]*\r?\n[ \t]*$/.test(child.text))
      return

    const previous = children[index - 1]
    const next = children[index + 1]

    if (!previous || !next || isComment(previous)) return

    if (
      isComment(next) &&
      !children
        .slice(index + 2)
        .some((sibling) => sibling.kind !== 'JSX_TEXT' && !isComment(sibling))
    )
      return

    const mutation = createMutation(child)
    const token = child.token('valueToken')
    const spacing = child.text.replace(/\r?\n/, '$&$&')

    mutation.replaceToken(token, factory.token(token.kind, spacing))
    registerDiagnostic(child, 'error', 'Add a blank line between siblings.', {
      kind: 'safe',
      message: 'Insert a blank line.',
      mutation,
    })
  })
}
