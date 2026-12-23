/**
 * worker 核心逻辑的离线测试（不联网）。
 *
 *   node --test src/index.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitEco } from './index.ts';

test('切出生态与相对路径', () => {
  const a = splitEco('/deb/pool/main/x/x-cmd/x-cmd_0.9.9_all.deb');
  assert.equal(a?.eco, 'deb');
  assert.equal(a?.rest, 'pool/main/x/x-cmd/x-cmd_0.9.9_all.deb');

  const b = splitEco('/rpm/Packages/x-cmd_0.9.9_all.rpm');
  assert.equal(b?.eco, 'rpm');
  assert.equal(b?.rest, 'Packages/x-cmd_0.9.9_all.rpm');

  const c = splitEco('/apk/x86_64/APKINDEX.tar.gz');
  assert.equal(c?.eco, 'apk');
  assert.equal(c?.rest, 'x86_64/APKINDEX.tar.gz');

  const d = splitEco('/pacman/x-cmd.db.tar.gz');
  assert.equal(d?.eco, 'pacman');
  assert.equal(d?.rest, 'x-cmd.db.tar.gz');
});

test('生态根路径切出空相对路径', () => {
  const a = splitEco('/deb');
  assert.equal(a?.eco, 'deb');
  assert.equal(a?.rest, '');
});

test('非生态路径不切分', () => {
  assert.equal(splitEco('/blog/foo'), null);
  assert.equal(splitEco('/'), null);
  // 前缀相同但不在生态段内
  assert.equal(splitEco('/debug'), null);
});

test('映射命中与未命中', () => {
  const maps = {
    deb: {
      'pool/main/x/x-cmd/x-cmd_0.9.9_all.deb':
        'https://github.com/x-cmd/deb/releases/download/x-cmd-0.9.9/x-cmd_0.9.9_all.deb',
    },
  };
  const split = splitEco('/deb/pool/main/x/x-cmd/x-cmd_0.9.9_all.deb');
  assert.ok(split);
  assert.equal(maps.deb[split.rest], 'https://github.com/x-cmd/deb/releases/download/x-cmd-0.9.9/x-cmd_0.9.9_all.deb');

  // 索引路径不在映射表里 → 透传
  const idx = splitEco('/deb/dists/stable/Release');
  assert.ok(idx);
  assert.equal(maps.deb[idx.rest], undefined);
});
