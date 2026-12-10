const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { taoZip, docZip } = require('../zipTinh');
const { taoXlsx } = require('../xlsxTinh');
const { kyTaiLen } = require('../kyS3');

test('zipTinh: tao va doc lai file zip giu nguyen tieng Viet UTF-8', () => {
  const goc = [
    { ten: 'manifest.json', duLieu: Buffer.from('{"phienBan":1}', 'utf8') },
    { ten: 'thư mục/ghi chú.txt', duLieu: Buffer.from('Nội dung tiếng Việt 123', 'utf8') }
  ];
  const zip = taoZip(goc);
  const ketQua = docZip(zip);

  assert.equal(ketQua.length, 2);
  assert.equal(ketQua[0].ten, 'manifest.json');
  assert.equal(ketQua[0].duLieu.toString('utf8'), '{"phienBan":1}');
  assert.equal(ketQua[1].ten, 'thư mục/ghi chú.txt');
  assert.equal(ketQua[1].duLieu.toString('utf8'), 'Nội dung tiếng Việt 123');
});

test('zipTinh: bao loi voi du lieu khong phai file zip', () => {
  assert.throws(() => docZip(Buffer.from('khong phai zip')), /Không phải file zip/);
});

test('zipTinh: ho tro doc entry nen deflate', () => {
  // Tao file zip co 1 entry deflate toi gian de kiem chung nhanh
  const payload = Buffer.from('xin chao deflate '.repeat(20), 'utf8');
  const compressed = zlib.deflateRawSync(payload);
  const nameBuf = Buffer.from('a.txt', 'utf8');

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8); // deflate
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(payload.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);

  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4);
  cd.writeUInt16LE(20, 6);
  cd.writeUInt16LE(8, 10);
  cd.writeUInt32LE(compressed.length, 20);
  cd.writeUInt32LE(payload.length, 24);
  cd.writeUInt16LE(nameBuf.length, 28);
  cd.writeUInt32LE(0, 42);

  const cdOffset = local.length + nameBuf.length + compressed.length;
  const cdSize = cd.length + nameBuf.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  const zip = Buffer.concat([local, nameBuf, compressed, cd, nameBuf, eocd]);
  const out = docZip(zip);
  assert.equal(out.length, 1);
  assert.equal(out[0].ten, 'a.txt');
  assert.equal(out[0].duLieu.toString('utf8'), payload.toString('utf8'));
});

test('xlsxTinh: tao file Excel hop le co 2 sheet va escape ky tu XML', () => {
  const xlsx = taoXlsx([
    {
      ten: 'Tháng 10-2026',
      hang: [
        [{ v: 'BẢNG CÔNG <TEST> & "OK"', s: 5 }],
        [{ v: 'STT', s: 1 }, { v: 'Công', s: 1 }],
        [{ v: 1, s: 7 }, { v: 0.5, s: 3 }, { v: '', s: 0 }]
      ],
      rong: [6, 12, 10],
      dongKhoa: 2,
      cotKhoa: 1
    },
    {
      ten: 'Chú thích',
      hang: [['Ngày', 'Nội dung'], ['01/10/2026', 'Đi công trình']],
      rong: [12, 40]
    }
  ]);

  const muc = docZip(xlsx);
  const tenMuc = muc.map((m) => m.ten);
  assert.ok(tenMuc.includes('[Content_Types].xml'));
  assert.ok(tenMuc.includes('xl/workbook.xml'));
  assert.ok(tenMuc.includes('xl/worksheets/sheet1.xml'));
  assert.ok(tenMuc.includes('xl/worksheets/sheet2.xml'));

  const sheet1 = muc.find((m) => m.ten === 'xl/worksheets/sheet1.xml').duLieu.toString('utf8');
  assert.match(sheet1, /&lt;TEST&gt; &amp; &quot;OK&quot;/);
  assert.match(sheet1, /state="frozen"/);
});

test('kyS3: ky Presigned PUT URL theo chuan AWS Signature V4', () => {
  const url = kyTaiLen(
    {
      endpoint: 'https://br-test.aws.neon.tech',
      bucket: 'cameratd-public',
      khoa: 'AKIA_TEST_KEY',
      biMat: 'SECRET_TEST_KEY',
      vung: 'us-east-2'
    },
    'san-pham/camera 1.jpg',
    { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' },
    900
  );

  const u = new URL(url);
  assert.equal(u.origin, 'https://br-test.aws.neon.tech');
  assert.equal(u.pathname, '/cameratd-public/san-pham/camera%201.jpg');
  assert.equal(u.searchParams.get('X-Amz-Algorithm'), 'AWS4-HMAC-SHA256');
  assert.equal(u.searchParams.get('X-Amz-Expires'), '900');
  assert.match(u.searchParams.get('X-Amz-Credential'), /^AKIA_TEST_KEY\/\d{8}\/us-east-2\/s3\/aws4_request$/);
  assert.equal(u.searchParams.get('X-Amz-SignedHeaders'), 'cache-control;content-type;host');
  assert.match(u.searchParams.get('X-Amz-Signature'), /^[a-f0-9]{64}$/);
});
