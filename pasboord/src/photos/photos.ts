import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

function folder() {
  const dir = new Directory(Paths.document, 'photos');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

const file = (name: string) => new File(folder(), name);

export const photos = {
  uri: (name: string) => file(name).uri,
  /** Copies a picked photo into the app, small enough for a card and always as JPEG. */
  async save(uri: string, width: number, height: number): Promise<string> {
    const job = ImageManipulator.manipulate(uri);
    if (Math.max(width, height) > 1600) job.resize(width > height ? { width: 1600 } : { height: 1600 });
    const image = await job.renderAsync();
    const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.jpg`;
    await new File(result.uri).move(file(name));
    return name;
  },
  read: (name: string): Uint8Array => file(name).bytesSync(),
  write(name: string, bytes: Uint8Array) {
    file(name).writeSync(bytes);
  },
  remove(name: string) {
    const f = file(name);
    if (f.exists) f.delete();
  },
};
