// Makes assets/photo-reader.html: a small page, with zxing-wasm built in, that finds barcodes in a
// photo. Expo's camera library can only read QR codes from photos on iPhone. Works offline.
// Run again after updating zxing-wasm: node scripts/build-photo-reader.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const dist = new URL('../node_modules/zxing-wasm/dist/', import.meta.url);
const script = readFileSync(new URL('iife/reader/index.js', dist), 'utf8').replaceAll('</script', '<\\/script');
const wasm = readFileSync(new URL('reader/zxing_reader.wasm', dist)).toString('base64');

writeFileSync(
  new URL('../assets/photo-reader.html', import.meta.url),
  `<!doctype html><meta charset="utf-8"><script>${script}</script><script>
const bytes = Uint8Array.from(atob('${wasm}'), (c) => c.charCodeAt(0));
ZXingWASM.prepareZXingModule({ overrides: { wasmBinary: bytes.buffer } });
const send = (message) => window.ReactNativeWebView.postMessage(JSON.stringify(message));
window.readPhoto = async (base64) => {
  try {
    const image = new Image();
    image.src = 'data:image/jpeg;base64,' + base64;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const found = await ZXingWASM.readBarcodes(pixels, { tryHarder: true, tryRotate: true, tryInvert: true, maxNumberOfSymbols: 8 });
    send({ found: found.filter((f) => f.isValid).map((f) => ({ format: f.format, data: f.text })) });
  } catch (error) {
    send({ error: String(error) });
  }
};
send({ ready: true });
</script>
`,
);
