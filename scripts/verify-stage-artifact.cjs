'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { validateReleaseManifest } = require('./release-policy.cjs');

function verifyStageArtifact(directory, revision, stageRequested, confirmation, manifest) {
  assert.match(revision, /^[0-9a-f]{40}$/);
  assert.ok(stageRequested === 'true' || stageRequested === 'false', 'Invalid staging mode');
  const release = validateReleaseManifest(manifest);
  if (stageRequested === 'true') {
    assert.equal(release.channel, 'dev', 'Only development staging is enabled pending release acceptance');
    assert.equal(confirmation, release.version, 'Confirm the exact development version');
  }
  const report = JSON.parse(fs.readFileSync(path.join(directory, 'integrity.json'), 'utf8'));
  assert.equal(report.sourceRevision, revision);
  assert.equal(report.version, release.version);
  assert.equal(report.channel, release.channel);
  assert.equal(report.filename, 'nyxlink-' + release.version + '.tgz');
  assert.match(report.sha256, /^[0-9a-f]{64}$/);
  assert.ok(Array.isArray(report.checks) && report.checks.length > 0);
  const file = path.join(directory, report.filename);
  assert.ok(fs.lstatSync(file).isFile(), 'Expected regular archive file');
  const sha256 = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  assert.equal(sha256, report.sha256, 'Archive integrity mismatch');
  return { version: release.version, sha256 };
}
if (require.main === module) {
  try {
    const [directory, revision, stageRequested, confirmation] = process.argv.slice(2);
    const result = verifyStageArtifact(directory, revision, stageRequested, confirmation, require('../package.json'));
    console.log('version=' + result.version);
    console.log('sha256=' + result.sha256);
  } catch {
    console.error('Staging preflight failed; verify revision, channel, confirmation and archive integrity.');
    process.exitCode = 1;
  }
}
module.exports = { verifyStageArtifact };
