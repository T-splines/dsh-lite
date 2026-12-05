// 发布工作流的回归测试：两条曾经出错、且只在「推 tag 之后」才会暴露的规则。
// 不跑 GitHub Actions，只解析 publish.yml 并检查关键约束。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const src = readFileSync(new URL('../.github/workflows/publish.yml', import.meta.url), 'utf8')

// 极简 YAML 取值：只需要取出每个 step 的 name / if / run 文本，避免引入依赖。
function steps() {
  const out = []
  const lines = src.split('\n')
  let cur = null
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const name = /^ {6}- name: (.*)$/.exec(line)
    if (name) {
      if (cur) out.push(cur)
      cur = { name: name[1].trim(), if: null, run: '' }
      continue
    }
    if (!cur) continue
    const ifm = /^ {8}if: (.*)$/.exec(line)
    if (ifm) cur.if = ifm[1].trim()
    if (/^ {8}run: \|\s*$/.test(line)) {
      const body = []
      for (let j = i + 1; j < lines.length; j += 1) {
        if (/^ {8}\S/.test(lines[j]) || /^ {6}- /.test(lines[j])) break
        body.push(lines[j])
      }
      cur.run = body.join('\n')
    }
  }
  if (cur) out.push(cur)
  return out
}

const find = (pred) => steps().filter(pred)

test('the GitHub Release step is not skipped just because npm already has the version', () => {
  const rel = find((s) => s.name === 'Publish GitHub Release')
  assert.equal(rel.length, 1, 'exactly one release step')
  assert.ok(rel[0].if, 'release step declares a condition')
  assert.ok(
    !rel[0].if.includes('steps.exists'),
    'release must not depend on the npm "already published" output: pushing a tag after a manual npm publish would then never create the Release',
  )
  assert.match(rel[0].if, /refs\/tags\/v/, 'release runs only for v* tag pushes')
})

test('the release tag is built from package.json, never from the branch name', () => {
  const rel = find((s) => s.name === 'Publish GitHub Release')[0]
  assert.match(rel.run, /VERSION_NO_V="\$\(node -p "require\('\.\/package\.json'\)\.version"\)"/, 'version comes from package.json')
  assert.match(rel.run, /TAG="v\$\{VERSION_NO_V\}"/, 'tag is v + version')
  assert.ok(
    !/gh release (create|view|upload) "\$\{GITHUB_REF_NAME\}/.test(rel.run),
    'release commands must use $TAG; GITHUB_REF_NAME is a branch name on workflow_dispatch',
  )
})

test('the workflow does not reference other packages or accounts', () => {
  assert.ok(!src.includes('@magic6'), 'no hardcoded sibling packages from the template source')
})
