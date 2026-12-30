import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

const read = path => readFileSync(path, 'utf8')
const root = 'src/dsgadmin'
const mission = root + '/scripts/5_mission/'
const profile = read(mission + 'DSGProfile.c')
const heartbeat = read(mission + 'DSGHeartbeat.c')
const reporter = read(mission + 'DSGReporter.c')
const backoff = read(mission + 'DSGBackoff.c')
const source = [profile, heartbeat, reporter, backoff].join('\n')

test('load one server mission module and only expected sources', () => {
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
  assert.deepEqual(files.filter(f => !f.isDirectory()).map(f => f.name).sort(),
    ['DSGBackoff.c', 'DSGHeartbeat.c', 'DSGProfile.c', 'DSGReporter.c', 'config.cpp'])
  assert.ok(files.every(f => !f.isSymbolicLink()))
  assert.match(read(root + '/config.cpp'), /files\[\] = \{"dsgadmin\/scripts\/5_mission"\}/)
  assert.match(reporter, /g_Game\.IsDedicatedServer\(\)/)
  assert.match(reporter, /override void OnMissionFinish\(\)/)
})

test('inactive example, endpoint validation and no tracked local keys', () => {
  assert.deepEqual(JSON.parse(read('examples/config.json.example')), {
    enabled: false, api_url: '', client_id: '', api_key: '', heartbeat_interval_seconds: 15, debug: false
  })
  assert.match(profile, /bool enabled = false/)
  assert.match(profile, /heartbeat_interval_seconds = 15/)
  assert.match(profile, /heartbeat_interval_seconds < 5 \|\| heartbeat_interval_seconds > 3600/)
  assert.match(profile, /origin = "https:\/\/127\.0\.0\.1"/)
  assert.doesNotMatch(source, /api_key\s*=\s*"[^"]+"|https:\/\/(?!127\.0\.0\.1")[a-z0-9]/i)
  const paths = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0')
  for (const path of paths)
    assert.doesNotMatch(path, /\.(biprivatekey|privatebikey|bikey|bisign|pem|vdf|pbo)$|(^|\/)(config\.json|\.env(\..*)?)$/i)
})

test('PA-05 allows only the disposable fixture on HTTPS loopback and blocks releases', () => {
  const example = JSON.parse(read('examples/loopback.json.example'))
  assert.equal(example.enabled, true)
  assert.equal(example.api_url, 'https://127.0.0.1:8443')
  assert.equal(example.api_key, 'example-only-do-not-use-in-production')
  assert.equal(example.client_id, '11111111-1111-4111-8111-111111111111')
  if (process.env.DSG_SPEC_DIR) {
    const fixture = JSON.parse(read(process.env.DSG_SPEC_DIR + '/examples/heartbeat.json'))
    assert.deepEqual({ client_id: example.client_id, api_key: example.api_key }, fixture.auth)
  }
  const gate = read('scripts/publish.ps1')
  assert.match(gate, /if \(!\$WhatIfPreference\) \{\s+throw 'PA-05 blocks/)
  assert.ok(gate.indexOf('PA-05 blocks') < gate.indexOf('& $SteamCmd'))

  // Execute the validation body with JavaScript equivalents of Enforce string helpers.
  const code = profile.split('    bool Valid()')[1].split('\n    }')[0]
    .replace(/\b(?:string|int) /g, 'let ')
    .replaceAll('.Length()', '.length').replaceAll('.IndexOf(', '.indexOf(')
    .replace('api_url.Substring(prefix.length, size)', 'api_url.slice(prefix.length)')
    .replace('port.ToInt()', 'Number(port)').replace('portNumber.ToString()', 'String(portNumber)')
  const validate = obj => runInNewContext('(() => ' + code + '})()', { ...example, ...obj })
  assert.equal(validate({}), true)
  assert.equal(validate({ api_url: 'https://127.0.0.1' }), true)
  for (const api_url of ['http://127.0.0.1', 'https://localhost', 'https://127.0.0.1.example.com',
    'https://127.0.0.1@evil.invalid', 'https://127.0.0.1:0', 'https://127.0.0.1:65536',
    'https://127.0.0.1:443/', 'https://127.0.0.1?x=1', 'https://127.0.0.1:123x'])
    assert.equal(validate({ api_url }), false, api_url)
  assert.equal(validate({ api_key: 'not-the-fixture' }), false)
  assert.equal(validate({ client_id: '11111111-1111-4111-8111-111111111112' }), false)
  for (const interval of [4, 5, 3600, 3601])
    assert.equal(validate({ heartbeat_interval_seconds: interval }), [5, 3600].includes(interval))
})

test('only asynchronous heartbeats and no raw callback output', () => {
  assert.equal(source.match(/\.POST\(/g)?.length, 1)
  assert.match(reporter, /\.POST\(request, "heartbeat", body\)/)
  assert.match(reporter, /api_url \+ "\/api\/v1\/"/)
  assert.doesNotMatch(source, /\b(?:POST_now|GET_now|GET|FILE|FILE_now|EnableDebug|DebugList|SetOption|DestroyRestApi|reset|Sleep)\s*\(/)
  assert.doesNotMatch(source, /\bPrint\((?!"\[DSGAdmin\]|message\))/)
  assert.match(reporter, /!m_Settings \|\| m_Pending/)
  assert.match(reporter, /m_Pending != request/)
  assert.match(reporter, /m_NextLog = now \+ 3600/)
  assert.match(heartbeat, /json\.Length\(\) <= 8192/)
  assert.doesNotMatch(heartbeat, /GetIdentity|GetPlainId|GetId|GetPosition|GetSteam/)
})

test('candidate fields match the optional sibling spec fixture', () => {
  const expected = ['auth', 'server_name', 'map', 'game_version', 'mod_version', 'player_count',
    'max_players', 'uptime_seconds', 'heartbeat_interval_seconds']
  const fields = Array.from(heartbeat.split('class DSGHeartbeat')[1].matchAll(/^    (?:ref DSGAuth|string|int) (\w+)/gm), m => m[1])
  assert.ok(heartbeat.includes('json.Replace("\\"world_name\\":", "\\"map\\":")'))
  assert.deepEqual(fields.map(name => name === 'world_name' ? 'map' : name), expected)
  assert.doesNotMatch(profile, /bool debug\b/)
  assert.ok(profile.includes('json.Replace("\\"debugLog\\"", "\\"debug\\"")'))
  if (process.env.DSG_SPEC_DIR) {
    const fixture = JSON.parse(read(process.env.DSG_SPEC_DIR + '/examples/heartbeat.json'))
    assert.deepEqual(Object.keys(fixture).sort(), expected.sort())
    assert.deepEqual(Object.keys(fixture.auth).sort(), ['api_key', 'client_id'])
    assert.equal(fixture.heartbeat_interval_seconds, 15)
  }
})

test('exercise the actual retry arithmetic over seven days and recovery', () => {
  // Only this small arithmetic class is shared syntax after removing Enforce types.
  // This does not emulate the engine, its REST implementation or the call queue.
  const body = backoff.slice(backoff.indexOf('int DelayMs'))
    .replace(/\bint (delay|i) =/g, 'let $1 =')
    .replace(/\b(?:int|bool) /g, '')
    .replace(/\bfailures\b/g, 'this.failures')
  const policy = runInNewContext('new class { failures = 0;\n' + body)
  for (const interval of [5, 15, 60, 300, 3600]) {
    let elapsed = 0
    let attempts = 0
    while (elapsed < 7 * 86400000) {
      const wait = policy.DelayMs(false, interval, attempts % 11)
      assert.ok(wait >= interval * 1000 && wait <= Math.max(300, interval) * 1100)
      assert.ok(policy.failures <= 6)
      elapsed += wait
      attempts++
    }
    assert.ok(attempts < 2100)
    assert.equal(policy.DelayMs(true, interval, 10), interval * 1000)
    assert.equal(policy.failures, 0)
  }
})
