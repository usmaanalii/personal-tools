import { globSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import * as chapterDemo from './api/supabase/route'
import * as deletionCallback from './auth/account-deletion/callback/route'
import * as deletion from './auth/account-deletion/route'
import * as signInCallback from './auth/callback/route'
import * as emailLink from './auth/email-link/route'
import * as signIn from './auth/sign-in/route'
import * as signOut from './auth/sign-out/route'

const authoredMethods = [
  'GET',
  'HEAD',
  'OPTIONS',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
]

// Each classification points to the route tests that own its access policy.
const routes = {
  'api/supabase/route.ts': {
    module: chapterDemo,
    methods: { GET: 'public chapter projection · api/supabase/route.test.ts' },
  },
  'auth/account-deletion/callback/route.ts': {
    module: deletionCallback,
    methods: {
      GET: 'session-bound proof callback · auth/account-deletion.test.ts',
    },
  },
  'auth/account-deletion/route.ts': {
    module: deletion,
    methods: {
      POST: 'authenticated same-origin cookie mutation · auth/account-deletion.test.ts',
    },
  },
  'auth/callback/route.ts': {
    module: signInCallback,
    methods: {
      GET: 'PKCE navigation callback · auth/google.test.ts and auth/email-link.test.ts',
    },
  },
  'auth/email-link/route.ts': {
    module: emailLink,
    methods: {
      POST: 'signed-out same-origin initiation · auth/email-link.test.ts',
    },
  },
  'auth/sign-in/route.ts': {
    module: signIn,
    methods: {
      POST: 'signed-out same-origin initiation · auth/google.test.ts',
    },
  },
  'auth/sign-out/route.ts': {
    module: signOut,
    methods: { POST: 'same-origin session mutation · auth/google.test.ts' },
  },
}

it('classifies every authored App Router handler and HTTP method', () => {
  const mounted = globSync('**/route.{js,jsx,ts,tsx}', {
    cwd: fileURLToPath(new URL('.', import.meta.url)),
  })

  expect(Object.keys(routes).sort()).toEqual(mounted.sort())
  for (const [path, { module, methods }] of Object.entries(routes)) {
    const exports = Object.keys(module).filter((name) =>
      authoredMethods.includes(name),
    )

    expect(exports.sort(), path).toEqual(Object.keys(methods).sort())
  }
})
