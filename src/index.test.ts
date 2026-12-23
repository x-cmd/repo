/**
 * worker 核心逻辑的离线测试（不联网）。
 *
 *   node --test src/index.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitEco, isRepoFile } from './index.ts';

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

test('仓文件与文档页分得清', () => {
  // 索引 / 包 / 公钥 ⇒ 仓文件（走仓，不走文档页）
  assert.equal(isRepoFile('dists/stable/Release'), true);
  assert.equal(isRepoFile('pool/main/x/x-cmd/x-cmd_0.9.9_all.deb'), true);
  assert.equal(isRepoFile('keys/x-cmd-official-signkey.asc'), true);
  assert.equal(isRepoFile('repodata/repomd.xml'), true);
  assert.equal(isRepoFile('Packages/x-cmd_0.9.9_all.rpm'), true);
  assert.equal(isRepoFile('noarch/APKINDEX.tar.gz'), true);
  assert.equal(isRepoFile('x86_64/APKINDEX.tar.gz'), true);
  assert.equal(isRepoFile('x-cmd.db'), true);
  assert.equal(isRepoFile('x-cmd.db.tar.gz'), true);
  assert.equal(isRepoFile('x-cmd_0.9.9_all.pkg.tar.zst'), true);

  // 文档页 ⇒ 不是仓文件
  assert.equal(isRepoFile('docs/0-install/cn.md'), false);
  assert.equal(isRepoFile('README.md'), false);
  assert.equal(isRepoFile('0-install/cn'), false);
});
