// Only for looking at the design in a browser.
const memory: Record<string, string> = {};

export const photos = {
  uri: (name: string) => memory[name] ?? (name.startsWith('data:') ? name : ''),
  async save(uri: string) {
    const name = `${Date.now()}.jpg`;
    memory[name] = uri;
    return name;
  },
  turn: async (name: string) => name,
  read: (_name: string) => new Uint8Array(),
  write(_name: string, _bytes: Uint8Array) {},
  remove(name: string) {
    delete memory[name];
  },
};
