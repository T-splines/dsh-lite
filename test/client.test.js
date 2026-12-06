import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// The full page discovers a plugin's browser bundle through `exports["./client"]`
// and orders it by `dsh.client.inject`. A bundle that exists but is not declared
// is silently never loaded — so the declaration is part of the feature.
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

test('the client bundle is declared where dsh-client-modules looks for it', () => {
  assert.equal(pkg.exports['./client'], './lib/client.js')
  assert.equal(pkg.dsh?.client?.platform, 'web')
  assert.deepEqual(pkg.dsh.client.inject, [
    '@deepseek-ai/dsh-client-locale',
    '@deepseek-ai/dsh-client-ui-context-menu',
    '@deepseek-ai/dsh-client-ui-slots',
  ])
})

test('the client bundle lists every service it reads in exports.inject', () => {
  assert.match(client, /exports\.inject\s*=\s*inject/)
  const injected = /const inject = \[([^\]]+)\]/.exec(client)?.[1] ?? ''
  for (const service of ['contextMenus', 'locale', 'slots']) {
    assert.ok(injected.includes(`'${service}'`), `inject must list ${service}`)
  }
  const reads = new Set([...client.matchAll(/ctx\.([A-Za-z]+)\./g)].map((match) => match[1]))
  for (const service of reads) {
    if (service === 'effect') continue // cordis fiber API, not a service
    assert.ok(injected.includes(`'${service}'`), `client reads ctx.${service} but does not inject it`)
  }
})

test('the client bundle registers both persistent sidebar entry and session menu items', () => {
  assert.match(client, /\/lite\/\?session=/)
  assert.match(client, /sidebar\.footer\.action/)
  assert.match(client, /dsh-lite\.sidebar-entry/)
  assert.match(client, /'session', 'sessionHeader'/)
})
