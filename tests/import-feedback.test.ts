import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { readImportFiles } from '../src/lib/import-files.ts';

test('archive errors identify the selected file without accepting a partial import', async () => {
  await assert.rejects(readImportFiles([new File(['broken'], 'damaged.zip')], () => true), /damaged.zip:/);
});

test('files that cannot be read are listed and the rest still import', async () => {
  const zip = new JSZip();
  zip.file('A.md', 'Keep');
  zip.file('a.md', 'Twin');
  zip.file('latin1.md', Uint8Array.of(0xc3));
  zip.file('binary.md', 'x\0y');
  const result = await readImportFiles([new File([await zip.generateAsync({ type: 'arraybuffer' })], 'vault.zip')], () => true);
  assert.deepEqual(result.files.map(file => file.path), ['A.md']);
  assert.deepEqual(result.problems.map(file => file.path), ['a.md', 'latin1.md', 'binary.md']);
  assert.deepEqual(result.skipped, ['a.md', 'latin1.md', 'binary.md']);
});

test('invalid UTF-8 identifies the affected loose or archived file', async () => {
  const bytes = Uint8Array.of(0xc3);
  const zip = new JSZip();
  zip.file('broken.md', bytes);
  for (const file of [
    new File([bytes], 'broken.md'),
    new File([await zip.generateAsync({ type: 'arraybuffer' })], 'vault.zip'),
  ]) {
    await assert.rejects(readImportFiles([file], () => true), /broken\.md: Not valid UTF-8/);
  }
});
