const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cameratd-kho-'));
process.env.KHO_DATA_DIR = tmpDir;
delete process.env.DATABASE_URL;

const kho = require('../kho');

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('kho.js: khoi tao che do file, doc mac dinh va ghi an toan', async () => {
  const cheDo = await kho.moKho({ 'muc-thu': [] });
  assert.equal(cheDo, 'file');
  assert.equal(kho.dangDungDB(), false);
  assert.deepEqual(kho.doc('muc-thu'), []);
  assert.deepEqual(kho.doc('khong-ton-tai', { a: 1 }), { a: 1 });

  assert.equal(await kho.ghi('muc-thu', [{ id: '1', ten: 'Camera' }]), true);
  assert.deepEqual(kho.doc('muc-thu'), [{ id: '1', ten: 'Camera' }]);

  // Sua ban doc ra khong duoc anh huong file da luu
  const ds = kho.doc('muc-thu');
  ds.push({ id: '2', ten: 'Dau ghi' });
  assert.equal(kho.doc('muc-thu').length, 1);

  assert.equal(await kho.ghi('muc-thu', ds), true);
  assert.equal(kho.doc('muc-thu').length, 2);
});
