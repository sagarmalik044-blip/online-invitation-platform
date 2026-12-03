// Types of the two parts of src/config/themes.json that vite.config.ts (`splitThemes`) ships: the first-load part and
// the full set of looks, fetched on demand.
declare module 'virtual:themes-first' {
  type Data = typeof import('../config/themes.json');
  const first: {
    default: keyof Data['themes'];
    order: (keyof Data['themes'])[];
    phone: Data['phone'];
    themes: Partial<Data['themes']>;
    index: Record<keyof Data['themes'], { label: string; swatch: [string, string, string] }>;
  };
  export default first;
}

declare module 'virtual:themes-all' {
  const all: (typeof import('../config/themes.json'))['themes'];
  export default all;
}
