import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
const root = 'src/dsgadmin'
const mission = root + '/scripts/5_mission/'
const profile = read(mission + 'DSGProfile.c')
const heartbeat = read(mission + 'DSGHeartbeat.c')
const reporter = read(mission + 'DSGReporter.c')
const backoff = read(mission + 'DSGBackoff.c')
const performance = read(mission + 'DSGPerformance.c')
const inventory = read(mission + 'DSGInventory.c')
const extensions = read(mission + 'DSGExtensions.c')
const source = [profile, heartbeat, reporter, backoff, performance, inventory, extensions].join('\n')

test('load one server mission module and only expected sources', () => {
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
  assert.deepEqual(files.filter(f => !f.isDirectory()).map(f => f.name).sort(),
    ['DSGBackoff.c', 'DSGExtensions.c', 'DSGHeartbeat.c', 'DSGInventory.c', 'DSGPerformance.c', 'DSGProfile.c', 'DSGReporter.c', 'config.cpp'])
  assert.ok(files.every(f => !f.isSymbolicLink()))
  const manifest = read('scripts/release.ps1').split('$files = @(')[1].split(')')[0]
  const packed = [...manifest.matchAll(/'([^']+)'/g)].map(m => m[1].replaceAll('\\', '/')).sort()
  assert.deepEqual(packed, readdirSync(root, { recursive: true }).filter(f => /\.(cpp|c)$/.test(f))
    .map(f => f.replaceAll('\\', '/')).sort())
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
  assert.doesNotMatch(source, /api_key\s*=\s*"[^"]+"|https?:\/\/[a-z0-9]/i)
  const paths = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0')
  for (const path of paths)
    assert.doesNotMatch(path, /\.(biprivatekey|privatebikey|bikey|bisign|pem|vdf|pbo)$|(^|\/)(config\.json|performance\.txt|inventory\.txt|shutdown\.txt|\.env(\..*)?)$/i)
})

test('PA-05 accepts HTTP and HTTPS origins and per-server credentials', () => {
  const example = JSON.parse(read('examples/loopback.json.example'))
  assert.equal(example.enabled, true)
  assert.equal(example.api_url, 'https://127.0.0.1:8443')
  assert.equal(example.api_key, 'example-only-do-not-use-in-production')
  assert.equal(example.client_id, '11111111-1111-4111-8111-111111111111')
  if (process.env.DSG_SPEC_DIR) {
    const fixture = JSON.parse(read(process.env.DSG_SPEC_DIR + '/examples/heartbeat.json'))
    assert.deepEqual({ client_id: example.client_id, api_key: example.api_key }, fixture.auth)
  }
  assert.doesNotMatch(source, /example-only-do-not-use-in-production|11111111-1111-4111-8111-111111111111/)
  assert.match(heartbeat, /auth.client_id = settings.client_id;/)
  assert.match(heartbeat, /auth.api_key = settings.api_key;/)

  // Execute the validation body with JavaScript equivalents of Enforce string helpers.
  const code = profile.split('    bool Valid()')[1].split('\n    }')[0]
    .replace(/\b(?:string|int|bool) /g, 'let ')
    .replaceAll('.Length()', '.length').replaceAll('.IndexOf(', '.indexOf(')
    .replace('api_url.IndexOfFrom(start, ":")', 'api_url.indexOf(":", start)')
    .replaceAll('.Trim()', '.trim()')
    .replaceAll('.Get(', '.charAt(')
    .replaceAll('.Substring(', '.substr(')
    .replace('octet.ToInt()', 'Number(octet)')
    .replace('port.ToInt()', 'Number(port)').replace('portNumber.ToString()', 'String(portNumber)')
  const validate = obj => runInNewContext('(() => ' + code + '})()', { ...example, ...obj })
  assert.equal(validate({}), true)
  for (const api_url of ['', 'ftp://example.org', 'http:/example.org', '//example.org', 'xhttp://a'])
    assert.equal(validate({ api_url }), false, api_url)
  for (const prefix of ['http://', 'https://']) {
    for (const host of ['127.0.0.1', '192.168.1.25:8080', '203.0.113.42', 'localhost',
      'DayZ-01.example.org:65535', '1234.example.org:1'])
      assert.equal(validate({ api_url: prefix + host }), true, prefix + host)
    for (const host of ['', ':443', 'a:', 'a:443:1', 'a:0443', 'a#fragment', 'a b', 'a%2fb',
      '.a', 'a..b', 'a.', '-a', 'a-.b', 'a'.repeat(64), 'abc.'.repeat(63) + 'ab',
      '256.0.0.1', '127.1', '010.0.0.1', '1.2.3.4.5', '127.0.0.1@evil.invalid',
      '127.0.0.1:0', '127.0.0.1:65536', '127.0.0.1:443/', '127.0.0.1?x=1', '127.0.0.1:123x'])
      assert.equal(validate({ api_url: prefix + host }), false, prefix + host)
  }
  assert.equal(validate({ api_url: 'https://dayz.example.org',
    client_id: '11111111-1111-4111-8111-111111111112', api_key: 'test-server-key' }), true)
  for (const blank of ['', '   ']) {
    assert.equal(validate({ api_key: blank }), false)
    assert.equal(validate({ client_id: blank }), false)
  }
  for (const interval of [4, 5, 3600, 3601])
    assert.equal(validate({ heartbeat_interval_seconds: interval }), [5, 3600].includes(interval))
})

test('Workshop publication requires confirmation before invoking SteamCMD', () => {
  const script = read('scripts/publish.ps1')
  const prompt = script.indexOf('if (!$PSCmdlet.ShouldProcess(')
  assert.ok(prompt > 0 && prompt < script.indexOf('& $SteamCmd'))
  assert.match(script.slice(0, prompt), /\$approvedDigest = Assert-DSGPackage .* -PassThru/)
  assert.match(script.slice(prompt, script.indexOf('& $SteamCmd')), /Assert-DSGPackage .* -ManifestSHA256 \$approvedDigest/)
  assert.match(read('scripts/release.ps1'), /Get-DSGPackageHashes .* -BeforeMetadata/)
  assert.match(script, /ConfirmImpact = 'High'/)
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
  assert.doesNotMatch(source, /GetIdentity|GetPlainId|GetId|GetPosition|GetSteam/)
})

test('baseline request contains only the documented status fields', () => {
  const fields = name => {
    const body = heartbeat.split('class ' + name + '\n{')[1].split('\n}')[0]
    return Array.from(body.matchAll(/^    (?:ref )?[\w<>]+ (\w+)\s*[;=]/gm),
      m => m[1] === 'world_name' ? 'map' : m[1]).sort()
  }
  const shape = {
    DSGHeartbeat: ['agent', 'auth', 'capabilities', 'instance_id', 'sequence_number', 'server', 'status'],
    DSGAuth: ['api_key', 'client_id'],
    DSGHeartbeatAgent: ['name', 'version'],
    DSGHeartbeatServer: ['game_version', 'map', 'max_players', 'name'],
    DSGHeartbeatStatus: ['heartbeat_interval_seconds', 'player_count', 'uptime_seconds']
  }
  for (const [name, expected] of Object.entries(shape))
    assert.deepEqual(fields(name), expected, name)
  assert.ok(heartbeat.includes('json.Replace("\\"world_name\\":", "\\"map\\":")'))
  assert.match(heartbeat, /capabilities = \{"reports_status"\};/)
  assert.match(heartbeat, /string name = "dsg-dayz-admin-client";/)
  assert.match(heartbeat, /class DSGHeartbeatAgent\s*\{[^}]*string version = "[0-9]+\.[0-9]+\.[0-9]+";/)
  assert.match(heartbeat, /status\.heartbeat_interval_seconds = settings\.heartbeat_interval_seconds;/)
  assert.doesNotMatch(heartbeat, /\b(?:extensions|server_name|mod_version)\b/)
  const success = reporter.split('override void OnSuccess')[1].split('override void OnError')[0]
  assert.match(success, /owner\.Complete\(this, IsAcknowledgment\(data\)\);/)
  assert.doesNotMatch(success, /Print|JsonFileLoader/)
  assert.doesNotMatch(profile, /bool debug\b/)
  assert.ok(profile.includes('json.Replace("\\"debugLog\\"", "\\"debug\\"")'))
  if (process.env.DSG_SPEC_DIR) {
    const fixture = JSON.parse(read(process.env.DSG_SPEC_DIR + '/examples/heartbeat.json'))
    assert.deepEqual(Object.keys(fixture).sort(), shape.DSGHeartbeat)
    assert.deepEqual(Object.keys(fixture.auth).sort(), shape.DSGAuth)
    assert.deepEqual(Object.keys(fixture.server).sort(), shape.DSGHeartbeatServer)
    assert.deepEqual(Object.keys(fixture.status).sort(), shape.DSGHeartbeatStatus)
    assert.deepEqual(fixture.agent, { name: 'dsg-dayz-admin-client', version: '0.2.0' })
    assert.deepEqual(fixture.capabilities, ['reports_status'])
    assert.equal(fixture.status.heartbeat_interval_seconds, 15)
    assert.equal(fixture.sequence_number, 1)
    assert.match(fixture.instance_id, uuidV4)
    assert.notEqual(fixture.instance_id, fixture.auth.client_id)
  }
})

// Run the bounded Enforce branches with JS equivalents for strings, arrays,
// profile access and the native mod table. Engine behavior still needs live checks.
function method(source, signature) {
  return (source.split(signature)[1].split('\n    }')[0] + '\n}')
    .replace(/\b(?:string|FileHandle|ModInfo|int|bool|array<string>|array<ref ModInfo>) /g, 'let ')
    .replaceAll('.IndexOf(', '.indexOf(').replaceAll('.Get(', '.charAt(')
    .replaceAll('.Length()', '.length').replaceAll('.Substring(', '.substr(')
    .replaceAll('new array<string>()', '[]')
    .replaceAll('new array<ref ModInfo>()', '[]').replaceAll('.Count()', '.length')
    .replaceAll('.Find(', '.indexOf(').replaceAll('.Insert(', '.push(')
    .replace('m_Grant.Split("\\n", lines)', 'lines = m_Grant.split("\\n").filter(Boolean)')
    .replace('m_Revision.ToString()', 'String(m_Revision)')
}

const readGrant = method(extensions, 'static string Read(DSGAdminSettings settings, string feature)')
  .replace('ReadFile(handle, grant, limit + 1)', 'readFile(limit + 1, data => { grant = data })')
  .replace('bytes != grant.length', 'bytes != Buffer.byteLength(grant)')
  .replace('grant.Replace(', 'grant = grant.replaceAll(')
function grant(feature, contents, overrides = {}) {
  return runInNewContext('(() => ' + readGrant + ')()', {
    settings: { ...JSON.parse(read('examples/loopback.json.example')), ...overrides }, Buffer, feature,
    FileExist: path => path === '$profile:DSGAdmin/' + feature + '.txt' && contents !== null,
    FileMode: { READ: 1 }, OpenFile: () => contents !== undefined, CloseFile: () => {},
    readFile: (limit, assign) => {
      const bytes = Buffer.from(contents).subarray(0, limit)
      assign(bytes.toString().split('\0')[0])
      return bytes.length
    }
  })
}

const addPair = method(extensions, 'static string Add(string body, string feature, string payload)')
  .replaceAll('candidate.Replace(', 'replace(').replace('candidate.length', 'Buffer.byteLength(candidate)')
  .replace('let candidate = body;', [
    'let candidate = body;',
    'function replace(key, replacement) {',
    '  const count = candidate.split(key).length - 1',
    '  candidate = candidate.replaceAll(key, replacement)',
    '  return count',
    '}'
  ].join('\n'))
const DSGExtensions = {
  Add: (body, feature, payload) => runInNewContext('(() => ' + addPair + ')()', { body, feature, payload, Buffer })
}

test('FPS requires matching provisioning and operator consent on each enabled attempt', () => {
  const settings = JSON.parse(read('examples/loopback.json.example'))
  const file = read('examples/performance.txt.example').trimEnd()
  const [receiver, operator] = file.split('\n')
  const allowed = (contents, overrides) => grant('performance', contents, overrides) !== ''
  assert.match(performance, /return DSGGrant\.Read\(settings, "performance"\) != "";/)
  for (const contents of [file, file + '\n', file.replace('\n', '\r\n') + '\r\n'])
    assert.equal(allowed(contents), true)
  for (const invalid of [null, undefined, '', receiver, operator, receiver + '\n' + receiver,
    file + '\nunknown', file + '\n' + operator, file + '\0extra', file + ' '.repeat(1025),
    file.replace(':8443', ':8444'), file.replace('reports_performance', 'reports_status')])
    assert.equal(allowed(invalid), false)
  assert.equal(allowed(file, { api_url: 'https://127.0.0.1:8444' }), false)
  assert.equal(allowed(file, { client_id: '22222222-2222-4222-8222-222222222222' }), false)
  for (const client_id of ['other', '1'.repeat(36), '11111111-1111-4111-8111-11111111111A',
    '11111111-1111-4111-8111-11111111111g', '11111111-1111-4111-8111-11111111111\n'])
    assert.equal(allowed(file.replaceAll(settings.client_id, client_id), { client_id }), false)

  assert.match(reporter, /void Start\(\)[^}]*m_PerformanceEnabled = DSGPerformance\.Permitted\(m_Settings\)/)
  assert.equal(source.match(/GetLastFPS\(/g)?.length, 1)
  const sample = reporter.slice(reporter.indexOf('if (m_PerformanceEnabled)'), reporter.indexOf('if (m_Inventory)'))
  for (const api_url of [settings.api_url, settings.api_url.replace('https:', 'http:')]) {
    let count = 0
    let contents = file.replaceAll(settings.api_url, api_url)
    const ctx = { m_PerformanceEnabled: true, m_Settings: { ...settings, api_url }, body: 'baseline',
      DSGPerformance: { Permitted: config => allowed(contents, config), Include: () => 'extended' },
      g_Game: { GetLastFPS: () => ++count } }
    runInNewContext(sample, ctx)
    assert.equal(ctx.body, 'extended')
    const saved = contents
    contents = null
    ctx.body = 'baseline'
    runInNewContext(sample, ctx)
    contents = saved
    runInNewContext(sample, ctx)
    assert.equal(ctx.body, 'baseline')
    assert.equal(count, 1)
  }
})

test('pair integer FPS with its capability or preserve baseline within the UTF-8 budget', () => {
  const code = performance.split('static string Include(string baseline, float fps)')[1].split('\n    }')[0]
    .replace(/\b(?:int|string) /g, 'let ')
    .replace('Math.Floor(', 'Math.floor(').replace('whole.ToString()', 'String(whole)')
  const include = (baseline, fps) => runInNewContext('(() => ' + code + '})()', { baseline, fps, DSGExtensions })
  const fixture = process.env.DSG_SPEC_DIR
    ? JSON.parse(read(process.env.DSG_SPEC_DIR + '/examples/performance.json'))
    : { capabilities: ['reports_status', 'reports_performance'], extensions: { performance: { server_fps: 42 } } }
  const { extensions, ...fields } = fixture
  fields.capabilities = ['reports_status']
  const baseline = JSON.stringify(fields)
  assert.deepEqual(JSON.parse(include(baseline, 41.5)), fixture)
  for (const [fps, expected] of [[0, 0], [0.49999997, 0], [0.5, 1], [42.49, 42], [999.5, 1000], [1000, 1000]]) {
    const sent = JSON.parse(include(baseline, fps))
    assert.deepEqual(sent.capabilities, ['reports_status', 'reports_performance'])
    assert.deepEqual(sent.extensions, { performance: { server_fps: expected } })
  }
  for (const fps of [-Infinity, -0.01, 1000.01, Infinity, NaN])
    assert.equal(include(baseline, fps), baseline)
  const tricky = { ...fields, auth: { api_key: '"capabilities":["reports_status"]' }, label: '世界' }
  assert.deepEqual(JSON.parse(include(JSON.stringify(tricky), 42)).auth, tricky.auth)
  const sized = n => JSON.stringify({ ...tricky, padding: 'x'.repeat(n) })
  const room = 8192 - Buffer.byteLength(include(sized(0), 42))
  assert.equal(Buffer.byteLength(include(sized(room), 42)), 8192)
  assert.equal(include(sized(room + 1), 42), sized(room + 1))
  assert.equal(include('{}', 42), '{}')
})

const inventoryGrant = read('examples/inventory.txt.example').trimEnd()
const grantedNames = ['Example Mod', 'Demo_2.0-Beta']
const plain = '{"capabilities":["reports_status"]}'

function makeInventory(file = inventoryGrant, settings = {}) {
  const ctx = {
    file, settings, DSGExtensions,
    m_Approved: [], m_Grant: '', m_LastList: '', m_Revision: 0, repair: false,
    DSGGrant: { Read: (config, feature) => grant(feature, ctx.file, config) },
    g_Game: { GetModInfos: table => {
      ctx.reads++
      for (const name of ctx.names) table.push(typeof name === 'object' ? name : {
        GetDefault: () => false, GetIsDLC: () => false, GetName: () => name
      })
    } },
    reads: 0, names: grantedNames
  }
  const run = signature => runInNewContext('(() => ' + method(inventory, signature) + ')()', ctx)
  ctx.ValidName = name => {
    ctx.name = name
    return run('protected bool ValidName(string name)')
  }
  if (!run('bool Configure(DSGAdminSettings settings)')) return null
  ctx.Permitted = () => run('bool Permitted(DSGAdminSettings settings)')
  ctx.Observe = () => run('protected string Observe()')
  ctx.Include = (body, sequence) => {
    Object.assign(ctx, { body, sequence })
    return run('string Include(string body, int sequence)')
  }
  return ctx
}

test('inventory requires both exact declarations and a strict bounded allowlist', () => {
  const [receiver, operator] = inventoryGrant.split('\n')
  const header = receiver + '\n' + operator + '\n'
  assert.ok(makeInventory(inventoryGrant.replaceAll('\n', '\r\n') + '\r\n'))
  const names = Array.from({ length: 32 }, (_, i) => 'mod ' + String(i).padEnd(64, 'x'))
  assert.ok(makeInventory(header + names.join('\n')))
  for (const invalid of [null, '', read('examples/performance.txt.example'), receiver, operator, header,
    header + names.join('\n') + '\nmod Z', inventoryGrant.replace(':8443', ':8444'),
    inventoryGrant.replaceAll('https:', 'http:'), inventoryGrant.replaceAll('11111111-', '22222222-'),
    inventoryGrant + '\nmod Example Mod', inventoryGrant + '\n\nmod Z', inventoryGrant + '\nunknown',
    inventoryGrant + '\0extra', inventoryGrant + 'X'.repeat(4097)])
    assert.equal(makeInventory(invalid), null)
  for (const name of ['', 'A'.repeat(65), ' é', 'Aé', ' X', 'X ', 'X\n', 'X"', 'X\\', 'X/', '_X', '*', 'X\tY'])
    assert.equal(makeInventory(header + 'mod ' + name + '\nmod B'), null, name)
})

test('only exact approved matches in stable order leave the host, unknown is distinct from []', () => {
  const client = makeInventory()
  const sample = (sequence, names) => {
    client.names = names
    return JSON.parse(client.Include(plain, sequence))
  }
  const full = sample(1, [{ GetDefault: () => true }, 'hidden', 'demo_2.0-beta', grantedNames[1],
    'private/path', grantedNames[0], grantedNames[1]])
  assert.deepEqual(full, {
    capabilities: ['reports_status', 'reports_inventory'],
    extensions: { inventory: { revision: 1, mods: grantedNames } }
  })
  const dlc = { GetDefault: () => false, GetIsDLC: () => true, GetName: () => grantedNames[0] }
  assert.deepEqual(sample(2, ['Example Mod 2', dlc, 'example mod']).extensions.inventory, { revision: 2, mods: [] })
  for (const names of [[], ['Example Mod', null], ['Example Mod', ''], Array(257).fill('Example Mod')])
    assert.deepEqual(sample(3, names), JSON.parse(plain))
  assert.deepEqual(sample(4, ['other']).extensions.inventory, { revision: 4, mods: [] })
  assert.deepEqual(sample(5, Array(256).fill('Example Mod')).extensions.inventory, { revision: 5, mods: ['Example Mod'] })
  assert.doesNotMatch(inventory, /GetVersion|GetAuthor|GetPicture|GetOverview|GetAction|Print\(/)
})

test('inventory references, repair, revision changes and rollover follow attempted POST sequence', () => {
  const client = makeInventory()
  const next = seq => JSON.parse(client.Include(plain, seq)).extensions.inventory
  const full = { revision: 1, mods: grantedNames }
  assert.deepEqual(next(1), full)
  assert.deepEqual(next(2), full)
  assert.deepEqual(next(3), { revision: 1 })
  client.repair = true
  assert.deepEqual(next(4), full)
  client.repair = false
  assert.deepEqual(next(5), { revision: 1 })
  assert.deepEqual(next(20), full)
  client.names = [grantedNames[1]]
  assert.deepEqual(next(21), { revision: 21, mods: client.names })
  assert.deepEqual(next(22), { revision: 21 })
  assert.deepEqual(next(2147483647), { revision: 21 })
  assert.deepEqual(next(1), { revision: 1, mods: client.names })
  assert.match(reporter, /if \(m_Inventory\)\s+m_Inventory\.repair = !success;/)
  assert.ok(reporter.indexOf('if (!context)') < reporter.indexOf('body = m_Inventory.Include('))
  assert.ok(reporter.indexOf('body = m_Inventory.Include(') < reporter.indexOf('m_LastSequence++;'))
  if (process.env.DSG_SPEC_DIR) {
    const fresh = makeInventory()
    for (const name of ['inventory', 'inventory-reference']) {
      const fixture = JSON.parse(read(process.env.DSG_SPEC_DIR + '/examples/' + name + '.json'))
      const { extensions, ...baseline } = fixture
      baseline.capabilities = ['reports_status']
      const sent = fresh.Include(JSON.stringify(baseline), baseline.sequence_number)
      assert.deepEqual(JSON.parse(sent), fixture)
    }
  }
})

test('independent FPS and inventory grants combine, withdraw and respect the shared byte budget', () => {
  const client = makeInventory()
  const withFPS = DSGExtensions.Add(plain, 'performance', '{"server_fps":42}')
  const combined = client.Include(withFPS, 1)
  const sent = JSON.parse(combined)
  assert.deepEqual(sent.capabilities.sort(), ['reports_inventory', 'reports_performance', 'reports_status'])
  assert.deepEqual(sent.extensions, { inventory: { revision: 1, mods: grantedNames }, performance: { server_fps: 42 } })
  const pad = count => withFPS.slice(0, -1) + ',"label":"世界' + 'a'.repeat(count) + '"}'
  const room = 8192 - Buffer.byteLength(client.Include(pad(0), 2))
  assert.equal(Buffer.byteLength(client.Include(pad(room), 2)), 8192)
  assert.equal(client.Include(pad(room + 1), 2), pad(room + 1))
  assert.deepEqual(JSON.parse(client.Include(withFPS, 3)).extensions.inventory, { revision: 3, mods: grantedNames })

  const branch = reporter.slice(reporter.indexOf('if (m_Inventory)'), reporter.indexOf('DSGPost request = new'))
  const ctx = { m_Inventory: client, m_Settings: {}, m_LastSequence: 3, body: withFPS }
  const reads = client.reads
  client.file = inventoryGrant.replace('Example Mod', 'Other')
  runInNewContext(branch, ctx)
  assert.equal(ctx.m_Inventory, null)
  client.file = inventoryGrant
  runInNewContext(branch, ctx)
  assert.equal(client.reads, reads)
  assert.equal(ctx.body, withFPS)
})

const shutdownGrant = read('examples/shutdown.txt.example').trimEnd()

// Exercise Stop, the final preflight and Submit together. Stubs intentionally
// lack REST creation, scheduling, cancellation, FPS and inventory APIs.
function finishHarness(options = {}) {
  const fixture = process.env.DSG_SPEC_DIR
    ? JSON.parse(read(process.env.DSG_SPEC_DIR + '/examples/shutdown.json'))
    : { instance_id: 'run', sequence_number: 5, capabilities: ['reports_status', 'reports_shutdown'],
        extensions: { shutdown: { mission_finish: true } } }
  const { extensions, ...baseline } = fixture
  baseline.capabilities = ['reports_status']
  const requests = []
  const removed = []
  const settings = { ...JSON.parse(read('examples/loopback.json.example')), ...options.settings }
  const queue = { Remove: item => removed.push(item) }
  const context = {
    SetHeader: value => assert.equal(value, 'application/json'),
    POST: (callback, path, body) => {
      assert.equal(path, 'heartbeat')
      requests.push({ callback, body: JSON.parse(body) })
      return options.result ?? 1
    }
  }
  const api = { GetRestContext: origin => {
    assert.equal(origin, settings.api_url + '/api/v1/')
    return options.noContext ? null : context
  } }
  const ctx = {
    g_Game: options.noGame ? null : {
      GetCallQueue: () => options.noQueue ? null : queue,
      GetMission: () => !options.noMission, GetWorld: () => !options.noWorld
    },
    GetRestApi: () => options.noApi ? null : api,
    m_InstanceId: fixture.instance_id, m_LastSequence: 4, m_Settings: settings, m_Pending: null,
    m_PerformanceEnabled: false, m_Inventory: null, m_ShutdownEnabled: true, s_FinishCallback: null,
    Send: 'periodic', CheckTimeout: 'watchdog', CALL_CATEGORY_SYSTEM: 0,
    DSGGrant: { Read: (config, feature) => grant(feature, options.file === undefined ? shutdownGrant : options.file, config) },
    DSGExtensions, DSGPost: class { owner = null },
    DSGHeartbeat: class {
      Encode(config, id, sequence, write) {
        assert.equal(config, settings)
        assert.equal(id, fixture.instance_id)
        write(options.body ?? JSON.stringify({ ...baseline, sequence_number: sequence }))
        return !options.invalid
      }
    }
  }
  const stop = method(reporter, 'void Stop()').replace('ScriptCallQueue queue', 'let queue')
  const finish = method(reporter, 'protected void TryMissionFinish()')
    .replace(/\b(RestApi|RestContext|DSGHeartbeat) /g, 'let ')
    .replace('m_LastSequence + 1, body)', 'm_LastSequence + 1, data => { body = data })')
  const submit = method(reporter, 'protected int Submit(RestContext context, DSGPost request, string body)')
  const run = () => runInNewContext(
    'function Submit(context, request, body) ' + submit +
    '\nfunction TryMissionFinish() ' + finish + '\n;(() => ' + stop + ')()', ctx)
  return { ctx, run, requests, removed, fixture }
}

test('each grant binds both declarations to the exact HTTP or HTTPS profile and registration', () => {
  const example = JSON.parse(read('examples/loopback.json.example'))
  for (const scheme of ['http', 'https']) {
    const api_url = scheme + '://192.168.1.25:8080'
    const settings = { api_url }
    const switched = { api_url: (scheme === 'http' ? 'https' : 'http') + '://192.168.1.25:8080' }
    for (const feature of ['performance', 'inventory', 'shutdown']) {
      const file = read('examples/' + feature + '.txt.example').trimEnd().replaceAll(example.api_url, api_url)
      assert.notEqual(grant(feature, file, settings), '')
      assert.equal(grant(feature, file, switched), '')
      assert.equal(grant(feature, file.replace(api_url, switched.api_url), settings), '')
      assert.equal(grant(feature, file.replace(api_url, switched.api_url), switched), '')
      assert.equal(grant(feature, file, { api_url: api_url.replace('8080', '8081') }), '')
      assert.equal(grant(feature, file, { api_url: api_url.replace('1.25', '1.26') }), '')
      assert.equal(grant(feature, file, { api_url, client_id: '22222222-2222-4222-8222-222222222222' }), '')
    }
    const file = inventoryGrant.replaceAll(example.api_url, api_url)
    const client = makeInventory(file, settings)
    assert.ok(client.Permitted())
    assert.deepEqual(JSON.parse(client.Include(plain, 1)).extensions.inventory.mods, grantedNames)
    assert.equal(makeInventory(file, switched), null)
    for (const config of [settings, switched]) {
      const final = finishHarness({ settings: config, file: shutdownGrant.replaceAll(example.api_url, api_url) })
      final.run()
      assert.deepEqual(final.requests.map(r => r.body), config === settings ? [final.fixture] : [])
    }
  }
})

test('only independent shutdown consent can add a final fresh attempt', () => {
  assert.match(reporter, /void Start\(\)[^}]*m_ShutdownEnabled = DSGGrant.Read\(m_Settings, "shutdown"\) != "";/)
  assert.match(reporter, /override void OnMissionFinish\(\)[^}]*m_DSGReporter\.Stop\(\);[^}]*super\.OnMissionFinish\(\);/)
  assert.equal(source.match(/TryMissionFinish\(\);/g)?.length, 1)
  for (let flags = 0; flags < 8; flags++) {
    const { ctx, run, requests, removed, fixture } = finishHarness()
    ctx.m_ShutdownEnabled = !!(flags & 1)
    ctx.m_PerformanceEnabled = !!(flags & 2)
    ctx.m_Inventory = flags & 4 ? makeInventory() : null
    run()
    assert.deepEqual(removed, ['periodic', 'watchdog'])
    assert.equal(requests.length, flags & 1)
    assert.equal(ctx.m_LastSequence, 4 + (flags & 1))
    if (requests.length) assert.deepEqual(requests[0].body, fixture)
    assert.equal(ctx.m_Settings, null)
    assert.equal(ctx.m_Inventory, null)
    run()
    assert.equal(requests.length, flags & 1)
  }
})

test('skip final delivery when withdrawn, busy, uninitialized, exhausted or unavailable', () => {
  const invalid = [null, '', inventoryGrant, shutdownGrant.split('\n')[0], shutdownGrant + '\nunknown',
    shutdownGrant.replaceAll('https:', 'http:'), shutdownGrant.replaceAll(':8443', ':8444'),
    shutdownGrant.replaceAll('11111111-', '22222222-')]
  for (const options of [...invalid.map(file => ({ file })), { noGame: true }, { noQueue: true },
    { noWorld: true }, { noMission: true }, { noApi: true }, { noContext: true }, { invalid: true },
    { body: plain.padEnd(8192) }, { body: '{}' }]) {
    const { ctx, run, requests } = finishHarness(options)
    run()
    assert.equal(requests.length, 0)
    assert.equal(ctx.m_LastSequence, 4)
    assert.equal(ctx.m_Settings, null)
  }
  for (const initial of [{ m_InstanceId: '' }, { m_LastSequence: 0 }, { m_LastSequence: 2147483647 },
    { m_Settings: null }, { m_Pending: { owner: {} } }]) {
    const { ctx, run, requests } = finishHarness()
    Object.assign(ctx, initial)
    const before = ctx.m_LastSequence
    run()
    assert.equal(requests.length, 0)
    assert.equal(ctx.m_LastSequence, before)
    if (initial.m_Pending) assert.equal(initial.m_Pending.owner, null)
  }
})

test('immediate errors and late callbacks never schedule work after finish', () => {
  for (const result of [-1, 0, 1, 5, 6]) {
    const { ctx, run, requests } = finishHarness({ result })
    ctx.m_LastSequence = 2147483646
    run()
    assert.equal(requests.length, 1)
    assert.equal(requests[0].body.sequence_number, 2147483647)
    assert.equal(requests[0].callback.owner, null)
    assert.equal(ctx.m_Pending, null)
    for (const signature of ['override void OnSuccess(string data, int dataSize)',
      'override void OnTimeout()', 'override void OnError(int errorCode)'])
      runInNewContext('(() => ' + method(reporter, signature) + ')()', requests[0].callback)
    assert.equal(ctx.m_LastSequence, 2147483647)
    assert.equal(requests.length, 1)
  }
})

const uuidV4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

test('only an empty JSON object acknowledges a heartbeat', () => {
  const check = reporter.split('protected bool IsAcknowledgment(string body)')[1].split('\n    }')[0]
    .replace(/\b(?:int|string) /g, 'let ')
    .replace('body.Length()', 'body.length')
    .replace('body.Substring(offset, count)', 'body.slice(offset, offset + count)')
    .replaceAll('part.Replace(', 'part = part.replaceAll(')
  const accepted = body => runInNewContext('(() => ' + check + '})()', { body })
  for (const body of ['{}', ' \t{\r\n }\n', '{ }', '{}'.padEnd(8193),
    ' '.repeat(1023) + '{}' + '\t'.repeat(9000), '{' + '\r\n'.repeat(8192) + '}'])
    assert.equal(accepted(body), true)
  for (const body of ['', ' ', 'null', '[]', '{}{}', '<html>', '{"action":1}', '{\v}', '{}\0', '{}'.padEnd(8193) + 'x', '{'.padEnd(8193) + '1}'])
    assert.equal(accepted(body), false)
})

test('validate map and game version before serialization', () => {
  assert.match(heartbeat, /!ValidLabel\(server\.world_name\) \|\| !ValidLabel\(server\.game_version\)/)
  const check = heartbeat.split('protected bool ValidLabel(string label)')[1].split('\n    }')[0]
    .replace(/\b(?:int|string|bool) /g, 'let ')
    .replace('label.LengthUtf8()', 'symbols.length')
    .replace('label.SubstringUtf8(i, 1)', 'symbols[i]')
    .replaceAll('symbol.Length()', 'symbol.length')
    .replace(/symbol\.Get\((\d)\)\.ToAscii\(\)/g, 'symbol[$1]')
  const valid = label => runInNewContext('(() => ' + check + '})()', { symbols: Array.from(label, c => Buffer.from(c)) })
  for (const label of ['A\tB', 'A\nB', 'A\0B', 'A\x1fB', 'A\x7fB', 'A\x80B', 'A\x9fB', ' ', '\uFEFF \u00a0', '\u2007\u3000', '界'.repeat(65)])
    assert.equal(valid(label), false)
  for (const label of ['chernarusplus', '1.30', 'A\u00a0B', '世界', 'А'.repeat(64), '🌍'.repeat(64)])
    assert.equal(valid(label), true)
})

test('a delayed native timeout releases exactly its own pending attempt', () => {
  assert.match(reporter, /override void OnTimeout\(\)[^}]*owner\.Complete\(this, false\)/)
  const watchdog = reporter.split('void CheckTimeout()')[1].split('\n    }')[0]
  const complete = reporter.split('void Complete(DSGPost request, bool success)')[1].split('\n    }')[0]
    .replace('g_Game.GetCallQueue(CALL_CATEGORY_SYSTEM).Remove(this.CheckTimeout);', '')
  const pending = { owner: {} }
  const scheduled = []
  const ctx = { g_Game: {}, m_Settings: {}, m_Inventory: null, m_Pending: pending, request: pending, success: false,
    Warn: () => {}, Schedule: ok => scheduled.push(ok) }
  runInNewContext('(() => ' + watchdog + '})()', ctx)
  assert.equal(ctx.m_Pending, pending)
  assert.deepEqual(scheduled, [])
  runInNewContext('(() => ' + complete + '})()', ctx)
  assert.equal(ctx.m_Pending, null)
  assert.equal(pending.owner, null)
  assert.deepEqual(scheduled, [false])
  const other = { owner: {} }
  ctx.m_Pending = other
  runInNewContext('(() => ' + complete + '})()', ctx)
  assert.equal(ctx.m_Pending, other)
  assert.deepEqual(scheduled, [false])
})

test('generate a lowercase UUID v4 once per reporter start', () => {
  assert.equal(reporter.match(/m_InstanceId\s*=(?!=)/g)?.length, 1)
  assert.match(reporter, /if \(m_InstanceId == "" \|\| m_LastSequence >= 2147483647\)\s*\{\s*if \(!BeginRun\(\)\)\s*return;/)
  assert.match(heartbeat, /server.name = "DayZ Server";/)
  assert.doesNotMatch(heartbeat, /server\.name\s*=.*client_id/)
  assert.match(heartbeat, /instance_id = instanceId;/)
  const generation = reporter.split('protected string NewInstanceId()')[1].split('\n    }')[0]
    .replace(/\b(?:string|int) /g, 'let ')
    .replaceAll('hex.Get(', 'hex.charAt(')
  // Cover both ends of DayZ RandomInt's half-open ranges deterministically.
  for (const RandomInt of [(min, max) => min, (min, max) => max - 1]) {
    const id = runInNewContext('(() => ' + generation + '})()', { Math: { RandomInt } })
    assert.match(id, uuidV4)
  }
})

test('consume a sequence once per attempted POST, including failed calls', () => {
  const begin = reporter.split('protected bool BeginRun()')[1].split('\n    }')[0]
    .replace('string nextId', 'let nextId')
  const prior = '22222222-2222-4222-8222-222222222222'
  const client_id = '11111111-1111-4111-8111-111111111111'
  const fresh = '33333333-3333-4333-8333-333333333333'
  for (const next of [prior, client_id, fresh]) {
    const ctx = { m_LastSequence: 2147483647, m_InstanceId: prior, m_Settings: { client_id },
      NewInstanceId: () => next, Warn: () => {}, Schedule: success => assert.equal(success, false) }
    assert.equal(runInNewContext('(() => ' + begin + '})()', ctx), next === fresh)
    assert.equal(ctx.m_LastSequence, next === fresh ? 0 : 2147483647)
    assert.equal(ctx.m_InstanceId, next === fresh ? fresh : prior)
  }
  assert.match(reporter, /sample\.Encode\(m_Settings, m_InstanceId, m_LastSequence \+ 1, body\)/)
  assert.match(heartbeat, /sequence_number = sequenceNumber;/)
  assert.equal(reporter.match(/m_LastSequence\+\+/g)?.length, 1)
  assert.match(reporter, /m_LastSequence\+\+;\s+return context\.POST\(/)
  assert.match(reporter, /int state = Submit\(context, request, body\);\s+if \(state >= ERestResultState\.EREST_ERROR \|\| state < 0\)\s+Complete\(request, false\);/)
  assert.doesNotMatch(reporter.slice(reporter.indexOf('void Complete(')), /m_LastSequence/)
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
