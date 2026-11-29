const test = require('node:test');
const assert = require('node:assert/strict');
const { createPlayer } = require('./helpers/player.cjs');

const state = () => ({ connected: true, time: 123456, position: 1200, ping: 30 });
const send = (node, player, value) => node.message({ data: JSON.stringify({
  op: 'playerUpdate', guildId: player.guildId, state: value
}) });

test('invalid gateway player states are rejected without modifying playback or triggering voice', async t => {
  const { manager, node, player } = createPlayer(t);
  const observations = [], checks = [];
  manager.on('playerUpdate', (...args) => observations.push(args));
  player.voice.check = value => checks.push(value);
  await send(node, player, state());
  assert.equal(player.ping, 30);
  for (const invalid of [undefined, null, [], {}, {...state(), position: -1},
    {...state(), time: '123'}, {...state(), connected: 'false'}, {...state(), ping: -2}]) {
    await assert.doesNotReject(send(node, player, invalid));
  }
  assert.equal(observations.length, 1);
  assert.deepEqual(checks, [true]);
  assert.deepEqual(player.get('lastState'), state());
  await send(node, player, {...state(), connected: false, ping: -1});
  assert.deepEqual(checks, [true, false]);
});

test('raw and player update observers cannot rewrite validated gateway state', async t => {
  const { manager, node, player } = createPlayer(t);
  const checks = [];
  player.voice.check = value => checks.push(value);
  manager.on('nodeRaw', (_node, payload) => {
    payload.state.connected = false;
    payload.state.ping = 999;
  });
  manager.on('playerUpdate', (_player, _track, payload) => {
    payload.state.connected = false;
    payload.state.position = -1;
  });
  await send(node, player, state());
  assert.deepEqual(player.get('lastState'), state());
  assert.equal(player.ping, 30);
  assert.deepEqual(checks, [true]);
});

test('raw observer session replacement discards the stale gateway update', async t => {
  const { manager, node, player } = createPlayer(t);
  const checks = [];
  player.voice.check = value => checks.push(value);
  manager.on('nodeRaw', () => { node.sessionId = 'replacement-session'; });
  await send(node, player, state());
  assert.equal(player.get('lastState'), undefined);
  assert.deepEqual(checks, []);
});

test('player update listener session replacement prevents subsequent voice work', async t => {
  const { manager, node, player } = createPlayer(t);
  const checks = [], preloads = [];
  player.voice.check = value => checks.push(value);
  player.requestQueuePreload = () => preloads.push(true);
  manager.on('playerUpdate', () => { node.sessionId = 'replacement-session'; });
  await send(node, player, state());
  assert.deepEqual(checks, []);
  assert.deepEqual(preloads, []);
});
