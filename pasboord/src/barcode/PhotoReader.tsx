import { scanFromURLAsync } from 'expo-camera';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

import { fromScan, type ScanResult } from './scan';

export interface PhotoReaderHandle {
  /** All different barcodes in the photo. Empty when there are none, or when reading failed. */
  read(photo: { uri: string; width: number; height: number }): Promise<ScanResult[]>;
}

type Raw = { format: string; data: string };
type Message = { ready?: true; found?: Raw[]; error?: string };

const TIMEOUT_MS = 15_000;

/** An invisible page that reads barcodes from a photo. Only exists while a photo is being read. */
export function PhotoReader({ ref }: { ref: Ref<PhotoReaderHandle> }) {
  const [html, setHtml] = useState<string | null>(null);
  const web = useRef<WebView<object>>(null);
  const job = useRef<{ base64: string; done: (found: Raw[]) => void } | null>(null);

  useImperativeHandle(ref, () => ({
    async read({ uri, width, height }) {
      let found: Raw[] = [];
      try {
        const edit = ImageManipulator.manipulate(uri);
        if (Math.max(width, height) > 2000) edit.resize(width > height ? { width: 2000 } : { height: 2000 });
        const image = await edit.renderAsync();
        const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.92, base64: true });
        const page = await Asset.fromModule(require('../../assets/photo-reader.html')).downloadAsync();
        const source = await new File(page.localUri!).text();
        found = await new Promise<Raw[]>((resolve) => {
          const timer = setTimeout(() => resolve([]), TIMEOUT_MS);
          job.current = {
            base64: base64!,
            done: (result) => {
              clearTimeout(timer);
              resolve(result);
            },
          };
          setHtml(source);
        });
      } catch {
        // Falls through to the iPhone's own reader below.
      } finally {
        job.current = null;
        setHtml(null);
      }
      if (found.length === 0) {
        const qr = await scanFromURLAsync(uri, ['qr']).catch(() => []);
        found = qr.map(({ data }) => ({ format: 'qr', data }));
      }
      const results = found.map((f) => fromScan(f.format, f.data)).filter((r) => r !== null);
      return results.filter(
        (r, i) => results.findIndex((o) => o.barcode.type === r.barcode.type && o.barcode.data === r.barcode.data) === i,
      );
    },
  }));

  if (html === null) return null;
  return (
    <View style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} pointerEvents="none" accessibilityElementsHidden>
      <WebView<object>
        ref={web}
        source={{ html }}
        originWhitelist={['*']}
        onError={() => job.current?.done([])}
        onMessage={({ nativeEvent }) => {
          const message = JSON.parse(nativeEvent.data) as Message;
          // Base64 has no quotes or backslashes, so it is safe inside this line of script.
          if (message.ready) web.current?.injectJavaScript(`readPhoto('${job.current?.base64 ?? ''}');true;`);
          else job.current?.done(message.found ?? []);
        }}
      />
    </View>
  );
}
