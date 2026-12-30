import type { FlagColor } from '@/theme/colors';

/**
 * The International Code of Signals: letters A to Z and numeral pennants 0 to 9.
 * Shapes traced from signal-flag-images 3.0.0 (public domain, signalflags.org).
 * Every flag is 180 high. A and B are swallowtails, numbers are tapered pennants.
 */
export interface FlagDesign {
  name: string;
  width: number;
  edge: string;
  parts: [FlagColor, string][];
}

export const FLAG_HEIGHT = 180;

export const flags = {
  A: {
    name: 'Alfa', width: 240, edge: 'M0,0H240L180,90L240,180H0Z',
    parts: [
      ['white', 'M0,0H120V180H0Z'],
      ['blue', 'M120,0H240L180,90L240,180H120Z'],
    ],
  },
  B: {
    name: 'Bravo', width: 240, edge: 'M0,0H240L180,90L240,180H0Z',
    parts: [
      ['red', 'M0,0H240L180,90L240,180H0Z'],
    ],
  },
  C: {
    name: 'Charlie', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['blue', 'M0,0H240V36H0Z'],
      ['white', 'M0,36H240V72H0Z'],
      ['red', 'M0,72H240V108H0Z'],
      ['white', 'M0,108H240V144H0Z'],
      ['blue', 'M0,144H240V180H0Z'],
    ],
  },
  D: {
    name: 'Delta', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['yellow', 'M0,0H240V36H0Z'],
      ['blue', 'M0,36H240V144H0Z'],
      ['yellow', 'M0,144H240V180H0Z'],
    ],
  },
  E: {
    name: 'Echo', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['blue', 'M0,0H240V90H0Z'],
      ['red', 'M0,90H240V180H0Z'],
    ],
  },
  F: {
    name: 'Foxtrot', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['white', 'M0,0H240V180H0ZM120,0L0,90L120,180L240,90L120,0'],
      ['red', 'M120,0L0,90L120,180L240,90Z'],
    ],
  },
  G: {
    name: 'Golf', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['yellow', 'M0,0H40V180H0Z'],
      ['blue', 'M40,0H80V180H40Z'],
      ['yellow', 'M80,0H120V180H80Z'],
      ['blue', 'M120,0H160V180H120Z'],
      ['yellow', 'M160,0H200V180H160Z'],
      ['blue', 'M200,0H240V180H200Z'],
    ],
  },
  H: {
    name: 'Hotel', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['white', 'M0,0H120V180H0Z'],
      ['red', 'M120,0H240V180H120Z'],
    ],
  },
  I: {
    name: 'India', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['yellow', 'M0,0H240V180H0ZM120,36A54,54 0 0 0 66,90A54,54 0 1 0 120,36'],
      ['black', 'M66,90A54,54 0 1 0 174,90A54,54 0 1 0 66,90Z'],
    ],
  },
  J: {
    name: 'Juliett', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['blue', 'M0,0H240V60H0Z'],
      ['white', 'M0,60H240V120H0Z'],
      ['blue', 'M0,120H240V180H0Z'],
    ],
  },
  K: {
    name: 'Kilo', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['yellow', 'M0,0H120V180H0Z'],
      ['blue', 'M120,0H240V180H120Z'],
    ],
  },
  L: {
    name: 'Lima', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['yellow', 'M0,0H120V180H240V90H0V0'],
      ['black', 'M240,0H120V180H0V90H240V0'],
    ],
  },
  M: {
    name: 'Mike', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['white', 'M0,0H30L240,157.5V180H210L0,22.5ZM210,0H240V22.5L30,180H0V157.5Z'],
      ['blue', 'M30,0H210L120,67.5ZM240,22.5V157.5L150,90ZM30,180H210L120,112.5ZM0,22.5V157.5L90,90Z'],
    ],
  },
  N: {
    name: 'November', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['blue', 'M0,0H60V180H120V0H180V180H240V135H0V90H240V45H0V0'],
      ['white', 'M240,0H180V180H120V0H60V180H0V45H240V90H0V135H240V0'],
    ],
  },
  O: {
    name: 'Oscar', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['red', 'M0,0L240,180V0Z'],
      ['yellow', 'M0,0L240,180H0Z'],
    ],
  },
  P: {
    name: 'Papa', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['blue', 'M0,0H240V180H0ZM60,45V135H180V45Z'],
      ['white', 'M60,45H180V135H60Z'],
    ],
  },
  Q: {
    name: 'Quebec', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['yellow', 'M0,0H240V180H0Z'],
    ],
  },
  R: {
    name: 'Romeo', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['yellow', 'M102,0H138V180H102ZM0,72H240V108H0Z'],
      ['red', 'M0,0H102V72H0ZM138,0H240V72H138ZM0,108H102V180H0ZM138,108H240V180H138Z'],
    ],
  },
  S: {
    name: 'Sierra', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['white', 'M0,0H240V180H0ZM60,45V135H180V45Z'],
      ['blue', 'M60,45H180V135H60Z'],
    ],
  },
  T: {
    name: 'Tango', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['red', 'M0,0H80V180H0Z'],
      ['white', 'M80,0H160V180H80Z'],
      ['blue', 'M160,0H240V180H160Z'],
    ],
  },
  U: {
    name: 'Uniform', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['red', 'M0,0H120V180H240V90H0V0'],
      ['white', 'M240,0H120V180H0V90H240V0'],
    ],
  },
  V: {
    name: 'Victor', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['red', 'M0,0H30L240,157.5V180H210L0,22.5ZM210,0H240V22.5L30,180H0V157.5Z'],
      ['white', 'M30,0H210L120,67.5ZM240,22.5V157.5L150,90ZM30,180H210L120,112.5ZM0,22.5V157.5L90,90Z'],
    ],
  },
  W: {
    name: 'Whiskey', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['blue', 'M0,0H240V180H0ZM40,30V150H200V30Z'],
      ['white', 'M40,30H200V150H40ZM80,60V120H160V60Z'],
      ['red', 'M80,60H160V120H80Z'],
    ],
  },
  X: {
    name: 'X-ray', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['blue', 'M102,0H138V180H102ZM0,72H240V108H0Z'],
      ['white', 'M0,0H102V72H0ZM138,0H240V72H138ZM0,108H102V180H0ZM138,108H240V180H138Z'],
    ],
  },
  Y: {
    name: 'Yankee', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['yellow', 'M0,0H48L0,36Z'],
      ['red', 'M48,0H96L0,72V36Z'],
      ['yellow', 'M96,0H144L0,108V72Z'],
      ['red', 'M144,0H192L0,144V108Z'],
      ['yellow', 'M192,0H240L0,180V144Z'],
      ['red', 'M240,0V36L48,180H0Z'],
      ['yellow', 'M240,36V72L96,180H48Z'],
      ['red', 'M240,72V108L144,180H96Z'],
      ['yellow', 'M240,108V144L192,180H144Z'],
      ['red', 'M240,144V180H192Z'],
    ],
  },
  Z: {
    name: 'Zulu', width: 240, edge: 'M0,0H240V180H0Z',
    parts: [
      ['yellow', 'M120,90L0,0H240Z'],
      ['blue', 'M120,90L240,0V180Z'],
      ['red', 'M120,90L240,180H0Z'],
      ['black', 'M120,90L0,180V0Z'],
    ],
  },
  N0: {
    name: '0', width: 360, edge: 'M0,0L360,60V120L0,180Z',
    parts: [
      ['yellow', 'M0,0L105,17.5V162.5L0,180Z'],
      ['red', 'M105,17.5L210,35V145L105,162.5Z'],
      ['yellow', 'M210,35L360,60V120L210,145Z'],
    ],
  },
  N1: {
    name: '1', width: 360, edge: 'M0,0L360,60V120L0,180Z',
    parts: [
      ['white', 'M0,0L360,60V120L0,180ZM135,45A45,45 0 0 0 90,90A45,45 0 1 0 135,45'],
      ['red', 'M90,90A45,45 0 1 0 180,90A45,45 0 1 0 90,90Z'],
    ],
  },
  N2: {
    name: '2', width: 360, edge: 'M0,0L360,60V120L0,180Z',
    parts: [
      ['blue', 'M0,0L360,60V120L0,180ZM135,45A45,45 0 0 0 90,90A45,45 0 1 0 135,45'],
      ['white', 'M90,90A45,45 0 1 0 180,90A45,45 0 1 0 90,90Z'],
    ],
  },
  N3: {
    name: '3', width: 360, edge: 'M0,0L360,60V120L0,180Z',
    parts: [
      ['red', 'M0,0L105,17.5V162.5L0,180Z'],
      ['white', 'M105,17.5L210,35V145L105,162.5Z'],
      ['blue', 'M210,35L360,60V120L210,145Z'],
    ],
  },
  N4: {
    name: '4', width: 360, edge: 'M0,0L360,60V120L0,180Z',
    parts: [
      ['white', 'M138,23V157L102,163V17ZM0,72H360V108H0Z'],
      ['red', 'M0,0V72H102V17ZM138,23V72H360V60ZM138,157V108H360V120ZM0,180V108H102V163Z'],
    ],
  },
  N5: {
    name: '5', width: 360, edge: 'M0,0L360,60V120L0,180Z',
    parts: [
      ['yellow', 'M0,0L150,25V155L0,180Z'],
      ['blue', 'M150,25L360,60V120L150,155Z'],
    ],
  },
  N6: {
    name: '6', width: 360, edge: 'M0,0L360,60V120L0,180Z',
    parts: [
      ['black', 'M0,0V90H360V60Z'],
      ['white', 'M0,180V90H360V120Z'],
    ],
  },
  N7: {
    name: '7', width: 360, edge: 'M0,0L360,60V120L0,180Z',
    parts: [
      ['yellow', 'M0,0V90H360V60Z'],
      ['red', 'M0,180V90H360V120Z'],
    ],
  },
  N8: {
    name: '8', width: 360, edge: 'M0,0L360,60V120L0,180Z',
    parts: [
      ['red', 'M138,23V157L102,163V17ZM0,72H360V108H0Z'],
      ['white', 'M0,0V72H102V17ZM138,23V72H360V60ZM138,157V108H360V120ZM0,180V108H102V163Z'],
    ],
  },
  N9: {
    name: '9', width: 360, edge: 'M0,0L360,60V120L0,180Z',
    parts: [
      ['white', 'M0,0V90H150V25Z'],
      ['black', 'M150,25V90H360V60Z'],
      ['yellow', 'M150,155V90H360V120Z'],
      ['red', 'M0,180V90H150V155Z'],
    ],
  },
} satisfies Record<string, FlagDesign>;

export type FlagId = Extract<keyof typeof flags, string>;

export const flagIds = Object.keys(flags) as FlagId[];
