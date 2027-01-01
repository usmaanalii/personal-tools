import { createQuranHandler } from './handler.ts'
import { createBundledMorphologyReader } from './bundled-morphology.ts'
import { createBundledLaneReader } from './bundled-lane.ts'
import { createBundledMufradatReader } from './bundled-mufradat.ts'
import { createBundledCoverageIndex } from './bundled-coverage.ts'
import { createCoverageLookup } from './coverage.ts'
import { resolveQuranOrigins } from '../_shared/quran-foundation/origins.ts'
import { resolveQuranCredentials } from './environment.ts'

const lane = createBundledLaneReader(Deno.readFile)
const mufradat = createBundledMufradatReader(Deno.readFile)
const credentials = resolveQuranCredentials({
  QF_ENV: Deno.env.get('QF_ENV'),
  QF_PRELIVE_CLIENT_ID: Deno.env.get('QF_PRELIVE_CLIENT_ID'),
  QF_PRELIVE_CLIENT_SECRET: Deno.env.get('QF_PRELIVE_CLIENT_SECRET'),
  QF_PRODUCTION_CLIENT_ID: Deno.env.get('QF_PRODUCTION_CLIENT_ID'),
  QF_PRODUCTION_CLIENT_SECRET: Deno.env.get('QF_PRODUCTION_CLIENT_SECRET'),
  QF_CLIENT_ID: Deno.env.get('QF_CLIENT_ID'),
  QF_CLIENT_SECRET: Deno.env.get('QF_CLIENT_SECRET'),
})

const handler = createQuranHandler({
  ...credentials,
  deploymentId: Deno.env.get('DENO_DEPLOYMENT_ID'),
  origins: resolveQuranOrigins(Deno.env.get('QF_ALLOWED_ORIGINS')),
  readMorphology: createBundledMorphologyReader(Deno.readFile),
  lane,
  mufradat,
  lookupCoverage: createCoverageLookup(
    createBundledCoverageIndex(Deno.readFile),
    {
      lane: lane.loadCoverageIndex,
      mufradat: mufradat.loadCoverageIndex,
    },
  ),
})

Deno.serve(handler)
