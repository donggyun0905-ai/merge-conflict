#!/usr/bin/env node
/**
 * Rebuilds src/data/diagrams/git.gen.json: runs every Git diagram (src/data/diagrams/gitSources.ts)
 * in the game's own Git engine. The engine runs in the test runner (it needs the browser shims in
 * src/tests/setup.ts), so this starts that one test file in write mode.
 *
 *   npm run diagrams          rewrite the JSON
 *   npm run diagrams -- --check   only compare (what CI does in the normal test run)
 */
import { spawnSync } from 'node:child_process'

const check = process.argv.includes('--check')
const r = spawnSync('npx', ['vitest', 'run', 'src/tests/gitDiagrams.test.ts'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, ...(check ? {} : { DIAGRAMS_WRITE: '1' }) },
})
if (!check && r.status === 0)
  console.log('\nsrc/data/diagrams/git.gen.json 을 새로 썼어요. 바뀐 그림을 위키에서 확인하세요.')
process.exit(r.status ?? 1)
