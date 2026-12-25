'use strict';
const test = require('node:test'); const assert = require('node:assert');
const { cmpVer, pickRelease } = require('../src/main/releases');
const rel = (tag, pre = false, extra = {}) => ({ tag_name: tag, prerelease: pre, assets: [{ name: 'CareDesk Setup.exe' }], ...extra });
const LIST = [rel('android-admin-v9.0.0'), rel('v1.4.15-nightly.2', true), rel('v1.4.14'), rel('v1.4.15-nightly.10', true), rel('v2.0.0', false, { draft: true }), rel('v1.4.99', false, { assets: [] })];

test('stable channel never gets a test version', () => { assert.equal(pickRelease(LIST, 'stable').tag_name, 'v1.4.14'); assert.equal(pickRelease(LIST).tag_name, 'v1.4.14'); });
test('all channel gets the newest desktop release, drafts and other apps excluded', () => assert.equal(pickRelease(LIST, 'all').tag_name, 'v1.4.15-nightly.10'));
test('the final release is newer than its test builds', () => { assert.ok(cmpVer('1.4.15', '1.4.15-nightly.10') > 0); assert.ok(cmpVer('1.4.15-nightly.1', '1.4.14') > 0); assert.ok(cmpVer('1.4.14', '1.4.15-nightly.1') < 0); });
