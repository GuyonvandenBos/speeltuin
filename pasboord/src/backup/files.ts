import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import type { Card } from '@/cards/types';
import appName from '@/config/app-name.json';
import { photos } from '@/photos/photos';

import { packBackup } from './backup';

/** Opens the iOS share sheet with one zip file. The copy inside the app is removed afterwards. */
export async function shareBackup(cards: Card[]) {
  const day = new Date().toLocaleDateString('sv-SE'); // 2026-12-30, in local time
  const file = new File(Paths.cache, `${appName.name}-backup-${day}.zip`);
  try {
    file.writeSync(packBackup(cards, photos.read));
    await shareAsync(file.uri, { mimeType: 'application/zip', UTI: 'public.zip-archive' });
  } finally {
    if (file.exists) file.delete();
  }
}

/** Null when the user cancels. */
export async function pickBackup(): Promise<Uint8Array | null> {
  const picked = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (picked.canceled) return null;
  const file = new File(picked.assets[0].uri);
  try {
    return file.bytesSync();
  } finally {
    file.delete();
  }
}
