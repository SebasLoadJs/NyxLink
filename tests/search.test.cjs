const test = require('node:test');
const assert = require('node:assert/strict');
const { Manager, Node, Track } = require('../dist');
const { NodeState } = require('../dist/src/typings/types');
const { DatabaseManager } = require('../dist/src/managers/DatabaseManager');
const { deferred } = require('./helpers/player.cjs');
function fixture(t, search = {}) {
  const manager = new Manager({ nodes: [{ host: '127.0.0.1', port: 2333, password: 'fixture' }], options: { database: { type: 'memory' }, search } });
  manager.database = new DatabaseManager(manager);
  const node = new Node(manager, { host: '127.0.0.1', port: 2333, password: 'fixture', identifier: 'search-node' });
  node.connected = true; node.state = NodeState.READY; node.sessionId = 'session-one';
  manager.nodes.nodes.set(node.identifier, node);
  t.after(() => manager.shutdown());
  return { manager, node };
}
function record() { return { encoded: 'opaque', info: { title: 'Song', author: 'Artist', length: 1000, identifier: 'id', uri: 'http://127.0.0.1/tone.wav', isStream: false, isSeekable: true, sourceName: 'http', position: 0 }, pluginInfo: {}, userData: {} }; }

test('backend search fallback is opt-in and uses the configured next source after empty', async t => {
  const { manager, node } = fixture(t, { fallbackPlatforms: ['soundcloud'] });
  const calls = [];
  node.rest.loadTracks = async identifier => { calls.push(identifier); return calls.length === 1 ? { loadType: 'empty', data: {} } : { loadType: 'search', data: [record()] }; };
  const result = await manager.search({ query: 'Song' });
  assert.equal(result.tracks.length, 1); assert.deepEqual(calls, ['ytsearch:Song', 'scsearch:Song']);
});

test('TTL cache clones results and keeps requesters isolated', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const { manager, node } = fixture(t, { cache: { ttlMs: 100, maxEntries: 2 } });
  let calls = 0; node.rest.loadTracks = async () => { calls++; return { loadType: 'track', data: record() }; };
  const first = await manager.search({ query: 'Song', requester: 'first' });
  first.tracks[0].userData.custom = 'private';
  const second = await manager.search({ query: 'Song', requester: 'second' });
  assert.equal(calls, 1); assert.equal(second.tracks[0].requester, 'second'); assert.equal(second.tracks[0].userData.custom, undefined);
  t.mock.timers.tick(101); await manager.search({ query: 'Song' }); assert.equal(calls, 2);
});

test('cached backend results are invalidated by session changes and capacity is bounded', async t => {
  const { manager, node } = fixture(t, { cache: { ttlMs: 10000, maxEntries: 1 } });
  let calls = 0; node.rest.loadTracks = async () => { calls++; return { loadType: 'track', data: record() }; };
  await manager.search({ query: 'a' }); await manager.search({ query: 'b' }); await manager.search({ query: 'a' }); assert.equal(calls, 3);
  node.sessionId = 'session-two'; await manager.search({ query: 'a' }); assert.equal(calls, 4);
});

test('a configured resolver can return metadata without sharing requester-specific results', async t => {
  let calls = 0;
  const { manager, node } = fixture(t, { cache: { ttlMs: 10000 }, resolver: async () => { calls++; return { loadType: 'track', data: record() }; } });
  node.rest.loadTracks = async () => { throw new Error('not expected'); };
  assert.equal((await manager.search({ query: 'custom' })).tracks.length, 1);
  await manager.search({ query: 'custom' }); assert.equal(calls, 2);
});

test('abort and shutdown reject pending search results and never return stale data', async t => {
  const { manager, node } = fixture(t);
  const pending = deferred(); const entered = deferred(); node.rest.loadTracks = async () => { entered.resolve(); return pending.promise; };
  const abort = new AbortController(); const searching = manager.search({ query: 'Song', signal: abort.signal });
  const rejected = assert.rejects(searching, /abort/i); await entered.promise; abort.abort(); await rejected;
  const closingSearch = manager.search({ query: 'Other' }); const closingRejected = assert.rejects(closingSearch, /shut|clos/i);
  await manager.shutdown(); await closingRejected; pending.resolve({ loadType: 'track', data: record() });
});

test('malformed search payloads fail explicitly and rate-limit errors do not trigger fallback', async t => {
  const { manager, node } = fixture(t, { fallbackPlatforms: ['soundcloud'] });
  node.rest.loadTracks = async () => ({ loadType: 'search', data: {} });
  await assert.rejects(manager.search({ query: 'Song' }), /search|response|payload|array/i);
  node.rest.loadTracks = async () => ({ loadType: 'unexpected', data: {} });
  await assert.rejects(manager.search({ query: 'Song' }), /search response/i);
  let calls = 0; node.rest.loadTracks = async () => { calls++; throw new Error('HTTP 429'); };
  await assert.rejects(manager.search({ query: 'Song' }), /429/); assert.equal(calls, 1);
});

test('native results respect disabled sources and URLs never receive text-search fallback prefixes', async t => {
  const { manager, node } = fixture(t, { fallbackPlatforms: ['soundcloud'] });
  const identifiers = []; node.rest.loadTracks = async identifier => { identifiers.push(identifier); return { loadType: 'empty', data: {} }; };
  await manager.search({ query: 'http://localhost/tone.wav' }); assert.deepEqual(identifiers, ['http://localhost/tone.wav']);
  manager.options.sources.disabledSources = ['http'];
  manager.resolveNativeSource = async () => ({ loadType: 'track', data: record() });
  assert.equal((await manager.search({ query: 'native' })).tracks.length, 0);
});

test('an abort during native resolution consumes the late rejection', async t => {
  const { manager } = fixture(t); const abort = new AbortController();
  manager.resolveNativeSource = () => { abort.abort(); return Promise.reject(new Error('late native failure')); };
  await assert.rejects(manager.search({ query: 'native', signal: abort.signal }), /abort/i);
  await new Promise(resolve => setImmediate(resolve));
});

test('cache and fallback remain disabled unless explicitly configured', async t => {
  const { manager, node } = fixture(t); let calls = 0;
  node.rest.loadTracks = async () => { calls++; return { loadType: 'empty', data: {} }; };
  await manager.search({ query: 'a' }); await manager.search({ query: 'a' }); assert.equal(calls, 2);
});

test('real search HTTP timeouts abort the socket and HTTP 429 preserves status without fallback', async t => {
  const http = require('node:http'); const { once } = require('node:events');
  const { HttpError } = require('../dist');
  let requests = 0; let mode = '429';
  const server = http.createServer((_req, res) => { requests++; if (mode === '429') { res.writeHead(429, { 'content-type': 'application/json' }); res.end(JSON.stringify({ message: 'local rate limit' })); } });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const { manager, node } = fixture(t, { timeoutMs: 1000, fallbackPlatforms: ['soundcloud'] });
  node.port = server.address().port;
  await assert.rejects(manager.search({ query: 'rate limited' }), error => error instanceof HttpError && error.statusCode === 429 && error.body.message === 'local rate limit');
  assert.equal(requests, 1);
  // Receiving an actual 429 must not race a tiny connection deadline on loaded
  // Windows runners. The stalled-server case still has its own short budget.
  manager.options.search.timeoutMs = 250;
  const timeoutStarted = Date.now();
  mode = 'hang'; await assert.rejects(manager.search({ query: 'timeout' }), /timeout|timed out/i); assert.equal(requests, 2);
  assert.ok(Date.now() - timeoutStarted < 2000, 'a stalled request must remain bounded');
  const controller = new AbortController(); const search = manager.search({ query: 'cancel', signal: controller.signal });
  const rejected = assert.rejects(search, /abort/i); setTimeout(() => controller.abort(), 10); await rejected;
});


test('overlapping searches use their own manager track options and clones preserve them', async t => {
  const first = fixture(t);
  first.manager.options.trackPartial = ['identifier', 'sourceName'];
  const entered = deferred();
  const pending = deferred();
  first.node.rest.loadTracks = async () => { entered.resolve(); return pending.promise; };
  const searching = first.manager.search({ query: 'first' });
  await entered.promise;
  const second = fixture(t);
  second.node.rest.loadTracks = async () => ({ loadType: 'track', data: record() });
  const full = (await second.manager.search({ query: 'second' })).tracks[0];
  pending.resolve({ loadType: 'track', data: record() });
  const partial = (await searching).tracks[0];
  assert.equal(full.isPartialTrack(), false);
  assert.equal(full.duration, 1000);
  assert.equal(partial.isPartialTrack(), true);
  assert.equal(partial.identifier, 'id');
  assert.equal(partial.duration, undefined);
  assert.equal(partial.clone().isPartialTrack(), true);
  assert.equal(partial.clone().duration, undefined);
  await second.manager.shutdown();
  assert.equal(full.clone().duration, 1000);
  assert.equal(partial.clone().isPartialTrack(), true);
});

test('full results and snapshot decoding are independent of the last manager partial options', async t => {
  const full = fixture(t);
  full.node.rest.loadTracks = async () => ({ loadType: 'track', data: record() });
  const partial = fixture(t);
  partial.manager.options.trackPartial = ['identifier'];
  const result = (await full.manager.search({ query: 'full' })).tracks[0];
  assert.equal(result.isPartialTrack(), false);
  assert.equal(result.duration, 1000);
  const { TrackCodec } = require('../dist');
  const restored = TrackCodec.restore(record());
  assert.equal(restored.isPartialTrack(), false);
  assert.equal(restored.sourceName, 'http');
  assert.equal(restored.duration, 1000);
});


test('partial search results retain complete wire metadata for persistence and source policy', async t => {
  const {manager,node}=fixture(t);
  manager.options.trackPartial=['identifier'];
  node.rest.loadTracks=async()=>({loadType:'track',data:record()});
  const partial=(await manager.search({query:'partial'})).tracks[0];
  assert.equal(partial.duration,undefined);
  assert.equal(partial.sourceName,undefined);
  assert.equal(partial.getInfo().length,1000);
  assert.equal(partial.getInfo().sourceName,'http');
  const {TrackCodec}=require('../dist');
  const restored=TrackCodec.restore(JSON.parse(JSON.stringify(TrackCodec.serialize(partial))));
  assert.equal(restored.duration,1000);
  assert.equal(restored.sourceName,'http');
  manager.options.sources.disabledSources=['http'];
  assert.deepEqual((await manager.search({query:'blocked'})).tracks,[]);
});

test('cached search results never cross node instances sharing an endpoint and session', async t => {
  const { manager, node: first } = fixture(t, { cache: { ttlMs: 60000 } });
  const second = new Node(manager, {
    identifier: 'same-endpoint-second',
    host: first.host, port: first.port, password: 'fixture',
  });
  second.connected = true;
  second.state = NodeState.READY;
  second.sessionId = first.sessionId;
  manager.nodes.nodes.set(second.identifier, second);
  assert.equal(first.uuid, second.uuid);
  let firstCalls = 0, secondCalls = 0;
  first.rest.loadTracks = async () => {
    firstCalls++;
    return { loadType: 'track', data: { ...record(), encoded: 'first-node-encoded' } };
  };
  second.rest.loadTracks = async () => {
    secondCalls++;
    return { loadType: 'track', data: { ...record(), encoded: 'second-node-encoded' } };
  };

  const a = await manager.search({ query: 'shared song', node: first.identifier });
  const b = await manager.search({ query: 'shared song', node: second.identifier });
  const repeated = await manager.search({ query: 'shared song', node: first.identifier });

  assert.equal(a.tracks[0].encoded, 'first-node-encoded');
  assert.equal(b.tracks[0].encoded, 'second-node-encoded');
  assert.equal(repeated.tracks[0].encoded, 'first-node-encoded');
  assert.equal(firstCalls, 1);
  assert.equal(secondCalls, 1);
});

test('node replacement never inherits the previous instance search cache', async t => {
  const { manager, node: original } = fixture(t, { cache: { ttlMs: 60000 } });
  let oldCalls = 0;
  original.rest.loadTracks = async () => {
    oldCalls++;
    return { loadType: 'track', data: { ...record(), encoded: 'old-node-record' } };
  };
  await manager.search({ query: 'same song', node: original.identifier });

  const replacement = new Node(manager, {
    identifier: original.identifier,
    host: original.host, port: original.port, password: 'fixture',
  });
  replacement.connected = true;
  replacement.state = NodeState.READY;
  replacement.sessionId = original.sessionId;
  manager.nodes.nodes.set(replacement.identifier, replacement);
  let newCalls = 0;
  replacement.rest.loadTracks = async () => {
    newCalls++;
    return { loadType: 'track', data: { ...record(), encoded: 'replacement-record' } };
  };

  const result = await manager.search({ query: 'same song', node: replacement.identifier });
  assert.equal(result.tracks[0].encoded, 'replacement-record');
  assert.equal(oldCalls, 1);
  assert.equal(newCalls, 1);
});

test('opt-in shared search preserves independent requesters when one subscriber aborts', async t => {
  const { manager, node } = fixture(t, { deduplicate: true });
  const entered = deferred(); const pending = deferred();
  let calls = 0;
  node.rest.loadTracks = async () => { calls++; entered.resolve(); return pending.promise; };
  const abort = new AbortController();
  const cancelled = manager.search({ query: 'coalesced', requester: 'cancelled', signal: abort.signal });
  const surviving = manager.search({ query: 'coalesced', requester: 'surviving' });
  const rejected = assert.rejects(cancelled, /abort/i);
  await entered.promise;
  abort.abort();
  await rejected;
  pending.resolve({ loadType: 'track', data: record() });
  const result = await surviving;
  assert.equal(calls, 1);
  assert.equal(result.tracks[0].requester, 'surviving');
});

test('pending search refuses stale results from rotated node sessions', async t => {
  const { manager, node } = fixture(t, { deduplicate: true, cache: { ttlMs: 60000 } });
  const entered = deferred(); const pending = deferred();
  node.rest.loadTracks = async () => { entered.resolve(); return pending.promise; };
  const search = manager.search({ query: 'stale session' });
  const rejected = assert.rejects(search, /node changed/i);
  await entered.promise;
  node.sessionId = 'session-two';
  pending.resolve({ loadType: 'track', data: record() });
  await rejected;
  let calls = 0;
  node.rest.loadTracks = async () => { calls++; return { loadType: 'track', data: { ...record(), encoded: 'new-session-track' } }; };
  assert.equal((await manager.search({ query: 'stale session' })).tracks[0].encoded, 'new-session-track');
  assert.equal(calls, 1, 'the stale response must not populate the cache');
});

test('pending search refuses responses from a replaced node with the same identifier', async t => {
  const { manager, node } = fixture(t, { deduplicate: true });
  const entered = deferred(); const pending = deferred();
  node.rest.loadTracks = async () => { entered.resolve(); return pending.promise; };
  const search = manager.search({ query: 'stale node', node: node.identifier });
  const rejected = assert.rejects(search, /node changed/i);
  await entered.promise;
  const replacement = new Node(manager, {
    identifier: node.identifier, host: node.host, port: node.port, password: 'fixture',
  });
  replacement.connected = true; replacement.state = NodeState.READY;
  replacement.sessionId = node.sessionId;
  manager.nodes.nodes.set(replacement.identifier, replacement);
  pending.resolve({ loadType: 'track', data: record() });
  await rejected;
  replacement.rest.loadTracks = async () => ({ loadType: 'track', data: { ...record(), encoded: 'replacement-track' } });
  assert.equal((await manager.search({ query: 'stale node', node: node.identifier })).tracks[0].encoded, 'replacement-track');
});

test('backend inventory replacement with the same version invalidates cached searches', async t => {
  const { BackendDetector } = require('../dist');
  const { manager, node } = fixture(t, { cache: { ttlMs: 60000 } });
  const inventory = { version: { semver: '4.2.2' } };
  node.backend = BackendDetector.detect(inventory);
  let calls = 0;
  node.rest.loadTracks = async () => ({ loadType: 'track', data: { ...record(), encoded: 'generation-' + (++calls) } });
  assert.equal((await manager.search({ query: 'same version' })).tracks[0].encoded, 'generation-1');
  node.backend = BackendDetector.detect(inventory);
  assert.equal((await manager.search({ query: 'same version' })).tracks[0].encoded, 'generation-2');
  assert.equal((await manager.search({ query: 'same version' })).tracks[0].encoded, 'generation-2');
  assert.equal(calls, 2);
});

test('new backend inventory does not coalesce with an older pending search of the same version', async t => {
  const { BackendDetector } = require('../dist');
  const { manager, node } = fixture(t, { deduplicate: true, cache: { ttlMs: 60000 } });
  const inventory = { version: { semver: '4.2.2' } };
  node.backend = BackendDetector.detect(inventory);
  const entered = deferred(), pending = deferred();
  let calls = 0;
  node.rest.loadTracks = async () => {
    if (++calls === 1) { entered.resolve(); return pending.promise; }
    return { loadType: 'track', data: { ...record(), encoded: 'new-inventory' } };
  };
  const old = manager.search({ query: 'same song' });
  const rejected = assert.rejects(old, /node changed/i);
  await entered.promise;
  node.backend = BackendDetector.detect(inventory);
  try {
    assert.equal((await manager.search({ query: 'same song' })).tracks[0].encoded, 'new-inventory');
  } finally {
    pending.resolve({ loadType: 'track', data: record() });
  }
  await rejected;
  assert.equal(calls, 2);
});

test('extended playlist metadata survives manager search without changing legacy duration or client limit', async t => {
  const { manager, node } = fixture(t, { playlistLoadLimit: 1, cache: { ttlMs: 10000 } });
  const metadata = { identifier: 'album-id', uri: 'https://example.com/album/album-id', artworkUrl: null,
    author: 'Artist', authorUrl: null, sourceName: 'spotify', totalTracks: 20, loadedTracks: 2,
    totalDuration: null, loadedDuration: 2000, isPartial: true, isAlbum: true, isExplicit: false,
    createdAt: '2026-01-01T00:00:00.000Z' };
  const raw = { loadType: 'playlist', data: { info: { name: 'Album', selectedTrack: -1, ...metadata },
    pluginInfo: { legacy: 'kept' }, tracks: [record(), record()] } };
  let calls = 0;
  node.rest.loadTracks = async () => { calls++; return raw; };
  const first = await manager.search({ query: 'https://example.com/album/album-id' });
  assert.deepEqual(first.playlistMetadata, metadata);
  assert.deepEqual(first.playlistInfo, { name: 'Album', selectedTrack: -1, duration: 2000 });
  assert.deepEqual(first.playlistPluginInfo, { legacy: 'kept' });
  assert.equal(first.tracks.length, 1);
  first.playlistMetadata.author = 'changed';
  const second = await manager.search({ query: 'https://example.com/album/album-id' });
  assert.equal(calls, 1);
  assert.equal(second.playlistMetadata.author, 'Artist');
  assert.equal(raw.data.info.author, 'Artist');
});

test('legacy playlist responses do not fabricate extended fields', () => {
  const { SearchResult } = require('../dist');
  const result = new SearchResult({ loadType: 'playlist', data: {
    info: { name: 'Legacy', selectedTrack: 0 }, tracks: [record()], pluginInfo: {}
  } });
  assert.equal(result.playlistMetadata, undefined);
  assert.deepEqual(result.playlistInfo, { name: 'Legacy', selectedTrack: 0, duration: 1000 });
  assert.equal(new SearchResult({ loadType: 'empty', data: {} }).playlistMetadata, undefined);
});

test('optional malformed playlist fields do not discard playable tracks or invent totals', () => {
  const { SearchResult } = require('../dist');
  const result = new SearchResult({ loadType: 'playlist', data: {
    info: { name: 'Partial', selectedTrack: -1, totalTracks: -1, loadedTracks: 1.5,
      loadedDuration: Infinity, totalDuration: null, artworkUrl: {}, isAlbum: 'yes',
      isExplicit: false, createdAt: 'invalid', updatedAt: null, unrelated: 'ignored' },
    tracks: [record()], pluginInfo: {}
  } });
  assert.deepEqual(result.playlistMetadata, { totalDuration: null, isExplicit: false, updatedAt: null });
  assert.equal(result.tracks.length, 1);
});

test('verified international provider aliases resolve and respect disabled-source policy', () => {
  const { sourcePrefix, sourceProvider, disabledSource, requiresNodeLink } = require('../dist/src/search/SourceRouting');
  const pairs = { qqmusic: 'qqsearch', netease: 'ntsearch', jiosaavn: 'jssearch', qobuz: 'qbsearch',
    yandexmusic: 'ymsearch', vkmusic: 'vksearch', bandcamp: 'bcsearch', audiomack: 'admsearch', anghami: 'agsearch' };
  for (const [name, prefix] of Object.entries(pairs)) {
    assert.equal(sourcePrefix(name.toUpperCase()), prefix);
    assert.equal(sourceProvider(prefix), name);
    assert.equal(disabledSource(prefix, [name]), true);
    assert.equal(disabledSource(name, [prefix.toUpperCase()]), true);
  }
  assert.equal(disabledSource('qbisrc', ['qobuz']), true);
  for (const name of ['qqmusic', 'netease', 'anghami']) assert.equal(requiresNodeLink(name), true);
  for (const name of ['jiosaavn', 'qobuz', 'yandexmusic']) assert.equal(requiresNodeLink(name), false);
});

test('NodeLink-only canonical sources are blocked on an explicit Lavalink node', async t => {
  const { manager, node } = fixture(t);
  let calls = 0;
  node.rest.loadTracks = async () => { calls++; return { loadType: 'empty', data: {} }; };
  for (const source of ['qqmusic', 'netease', 'anghami']) {
    await assert.rejects(manager.search({ query: 'Song', source, node: node.identifier }), /unavailable/i);
  }
  assert.equal(calls, 0);
});

test('JioSaavn uses its shared prefix on an advertised LavaSrc node', async t => {
  const { manager, node } = fixture(t);
  const { LavalinkAdapter } = require('../dist');
  node.backend = new LavalinkAdapter('4.2.2', new Set(['source:jiosaavn']), [{ name: 'lavasrc', version: 'fixture' }]);
  const calls = [];
  node.rest.loadTracks = async identifier => { calls.push(identifier); return { loadType: 'empty', data: {} }; };
  await manager.search({ query: 'Song', source: 'jiosaavn', node: node.identifier });
  assert.deepEqual(calls, ['jssearch:Song']);
  manager.options.sources.disabledSources = ['JIOSAAVN'];
  await assert.rejects(manager.search({ query: 'Song', source: 'jssearch', node: node.identifier }), /disabled/i);
  assert.equal(calls.length, 1);
});
