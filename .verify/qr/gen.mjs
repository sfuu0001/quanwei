import QRCode from 'qrcode';
import fs from 'node:fs';

const url = 'https://urbradar.com/';
const out = 'C:/Users/Public/wb-p0-ws/.verify/qr';

// 1) 纯黑码（最通用、最可靠）
await QRCode.toFile(`${out}/urbradar-qr-black.png`, url, {
  errorCorrectionLevel: 'H',
  type: 'png',
  width: 1024,
  margin: 4,
  color: { dark: '#000000', light: '#ffffff' },
});

// 2) SVG 矢量版（可无损放大/印刷）
const svg = await QRCode.toString(url, {
  errorCorrectionLevel: 'H',
  type: 'svg',
  margin: 4,
  color: { dark: '#000000', light: '#ffffff' },
});
fs.writeFileSync(`${out}/urbradar-qr.svg`, svg);

// 3) 带品牌底色的海报版（暖调，与站点一致）
await QRCode.toFile(`${out}/urbradar-qr-brand.png`, url, {
  errorCorrectionLevel: 'H',
  type: 'png',
  width: 1024,
  margin: 3,
  color: { dark: '#12100E', light: '#F5EFE6' },
});

console.log('done');
