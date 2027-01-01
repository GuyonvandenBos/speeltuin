// Only for looking at the design in a browser.
import { Txt } from './Txt';

export function DateField({ mode, value }: { mode: 'date' | 'time'; value: Date; label: string; onChange: (value: Date) => void }) {
  return <Txt>{mode === 'date' ? value.toLocaleDateString('nl-NL') : value.toTimeString().slice(0, 5)}</Txt>;
}
