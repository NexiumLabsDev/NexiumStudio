/**
 * The color themes. Each one drives the interface, the editor, the terminal and
 * the window frame, so a new theme only needs an entry here.
 */
export interface Theme {
  id: string;
  name: string;
  mode: 'dark' | 'light';
  colors: {
    /** Window background. */
    ink: string;
    /** Editor and terminal background. */
    editor: string;
    panel: string;
    raised: string;
    text: string;
    muted: string;
    faint: string;
    /** Borders and hover washes are this color, mostly transparent. */
    tint: string;
    accent: string;
    accentBright: string;
    accentEnd: string;
    accent2: string;
    onAccent: string;
    danger: string;
    warning: string;
    /** Text fields. */
    well: string;
    selection: string;
  };
  syntax: {
    text: string;
    comment: string;
    keyword: string;
    string: string;
    number: string;
    type: string;
    function: string;
    special: string;
    operator: string;
    delimiter: string;
    attribute: string;
    regexp: string;
  };
}

export const themes: readonly Theme[] = [
  {
    id: 'nexium',
    name: 'Nexium',
    mode: 'dark',
    colors: {
      ink: '#040806',
      editor: '#070d0a',
      panel: '#0a130f',
      raised: '#0f1b15',
      text: '#eaf4ed',
      muted: '#9aaba0',
      faint: '#5f7567',
      tint: '#d5ffe6',
      accent: '#79ff9f',
      accentBright: '#b4ffc9',
      accentEnd: '#55ec84',
      accent2: '#62e6d0',
      onAccent: '#03140a',
      danger: '#ff8c8c',
      warning: '#e3dc95',
      well: '#020504',
      selection: '#1f5535',
    },
    syntax: {
      text: '#dce8e0',
      comment: '#5f7567',
      keyword: '#79ff9f',
      string: '#e3dc95',
      number: '#ffb980',
      type: '#62e6d0',
      function: '#a9d8ff',
      special: '#c9b8ff',
      operator: '#8fb8a0',
      delimiter: '#8a9d91',
      attribute: '#b4ffc9',
      regexp: '#ff9d9d',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight',
    mode: 'dark',
    colors: {
      ink: '#05070f',
      editor: '#0a0e1a',
      panel: '#0d1222',
      raised: '#151c32',
      text: '#e8ecf8',
      muted: '#9aa3bd',
      faint: '#5d6788',
      tint: '#cdd8ff',
      accent: '#7aa2ff',
      accentBright: '#b8cdff',
      accentEnd: '#5c8aff',
      accent2: '#6fdcff',
      onAccent: '#050b1c',
      danger: '#ff8c9c',
      warning: '#e8d591',
      well: '#03040a',
      selection: '#24386e',
    },
    syntax: {
      text: '#dbe1f2',
      comment: '#5d6788',
      keyword: '#8fb0ff',
      string: '#a8e6a1',
      number: '#ffb980',
      type: '#6fdcff',
      function: '#c8b6ff',
      special: '#ff9ecb',
      operator: '#94a6d6',
      delimiter: '#8089a6',
      attribute: '#b8cdff',
      regexp: '#ff8c9c',
    },
  },
  {
    id: 'ember',
    name: 'Ember',
    mode: 'dark',
    colors: {
      ink: '#0d0705',
      editor: '#140c09',
      panel: '#1a100c',
      raised: '#271813',
      text: '#f6ece6',
      muted: '#b3a097',
      faint: '#7d675e',
      tint: '#ffdcc8',
      accent: '#ff9d66',
      accentBright: '#ffc4a3',
      accentEnd: '#ff8247',
      accent2: '#ffd166',
      onAccent: '#1c0a02',
      danger: '#ff7d7d',
      warning: '#ffd166',
      well: '#090403',
      selection: '#5c2f1b',
    },
    syntax: {
      text: '#eaddd5',
      comment: '#7d675e',
      keyword: '#ff9d66',
      string: '#d9d98a',
      number: '#ffd166',
      type: '#f2a7c3',
      function: '#ffc4a3',
      special: '#c9b8ff',
      operator: '#c29c8a',
      delimiter: '#9e8a81',
      attribute: '#ffc4a3',
      regexp: '#ff8c8c',
    },
  },
  {
    id: 'graphite',
    name: 'Graphite',
    mode: 'dark',
    colors: {
      ink: '#0f1012',
      editor: '#17181b',
      panel: '#1c1e21',
      raised: '#272a2f',
      text: '#e9eaec',
      muted: '#a2a6ad',
      faint: '#6b7078',
      tint: '#ffffff',
      accent: '#c3a6ff',
      accentBright: '#ded0ff',
      accentEnd: '#ad87ff',
      accent2: '#8bd5ca',
      onAccent: '#140b29',
      danger: '#ff8c8c',
      warning: '#e5c890',
      well: '#0a0b0c',
      selection: '#45376a',
    },
    syntax: {
      text: '#dcdee2',
      comment: '#6b7078',
      keyword: '#c3a6ff',
      string: '#a6d189',
      number: '#ef9f76',
      type: '#8bd5ca',
      function: '#8caaee',
      special: '#f4b8e4',
      operator: '#99a3b5',
      delimiter: '#8b9098',
      attribute: '#ded0ff',
      regexp: '#e78284',
    },
  },
  {
    id: 'daylight',
    name: 'Daylight',
    mode: 'light',
    colors: {
      ink: '#e8eeea',
      editor: '#ffffff',
      panel: '#f6f9f7',
      raised: '#ffffff',
      text: '#14211a',
      muted: '#4d6154',
      faint: '#7d8f83',
      tint: '#0f3d24',
      accent: '#0f7a3d',
      accentBright: '#0a5c2e',
      accentEnd: '#0d6c36',
      accent2: '#0c716a',
      onAccent: '#ffffff',
      danger: '#bd2f2b',
      warning: '#806300',
      well: '#ffffff',
      selection: '#bfe8cd',
    },
    syntax: {
      text: '#1d2b23',
      comment: '#6b7d71',
      keyword: '#0f7a3d',
      string: '#8a5a00',
      number: '#a94600',
      type: '#0c716a',
      function: '#1d5cb8',
      special: '#7a3fc2',
      operator: '#4a6856',
      delimiter: '#63736a',
      attribute: '#0a5c2e',
      regexp: '#b02a35',
    },
  },
];

export const DEFAULT_THEME = themes[0]!;

export function themeById(id: string): Theme {
  return themes.find((theme) => theme.id === id) ?? DEFAULT_THEME;
}
