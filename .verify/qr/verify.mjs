import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import fs from 'node:fs';

const files = ['urbradar-qr-black.png', 'urbradar-qr-brand.png'];
let allOk = true;
for (const f of files) {
  const buf = fs.readFileSync(`C:/Users/Public/wb-p0-ws/.verify/qr/${f}`);
  const png = PNG.sync.read(buf);
  const img = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  const decoded = img ? img.data : null;
  const ok = decoded === 'https://urbradar.com/';
  if (!ok) allOk = false;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + f + '  ' + png.width + 'x' + png.height + '  -> ' + JSON.stringify(decoded));
}
console.log(allOk ? '=== ALL DECODED OK ===' : '=== DECODE FAILED ===');
process.exit(allOk ? 0 : 1);
