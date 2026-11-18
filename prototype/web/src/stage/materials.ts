/**
 * Material library: gold and rose gold, pearl, a clear faceted stone, velvet, satin, lacquer, paper (with real
 * foil through metalness and roughness maps) and wax. 3d-high uses MeshPhysicalMaterial (clearcoat, iridescence,
 * sheen); 3d-low uses MeshStandardMaterial with the same colours.
 *
 * Run 3 (visual QA): no emissive anywhere. The old fresnel rim and emissive "light sweep" painted a yellow glow
 * onto the letters (QA-02); light now comes only from the studio environment and the lights, and the opening's
 * sweep is a real light sweep (the studio turns, see Stage). Metal colours come from dedicated theme tokens
 * (brand.metalGold, brand.metalRose) that are physically plausible reflectances, not from the UI accent colour.
 */
import * as THREE from 'three';

export type Quality = 'high' | 'low';

export interface Lib {
  /** the studio environment; applied through scene.environment so the pointer can turn it (raking light) */
  env: THREE.Texture;
  quality: Quality;
}

const physical = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(o);
const standard = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

/**
 * Real fabric surfaces (ASSET-MANIFEST.md assets 2 and 3, CC0): the photographed pile of velvet and weave of satin
 * as normal and roughness maps; the colour stays the theme's. Loaded once per page, attached when ready (3d-high).
 */
type FabricId = 'velvet' | 'satin';
const fabricCache = new Map<FabricId, Promise<{ normal: THREE.Texture; roughness: THREE.Texture }>>();
function fabricMaps(id: FabricId) {
  let p = fabricCache.get(id);
  if (!p) {
    const loader = new THREE.TextureLoader();
    const base = `/assets/textures/${id}/`;
    const prep = (t: THREE.Texture) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 8;
      return t;
    };
    p = Promise.all([loader.loadAsync(`${base}normal.webp`), loader.loadAsync(`${base}roughness.webp`)]).then(([n, r]) => ({ normal: prep(n), roughness: prep(r) }));
    fabricCache.set(id, p);
  }
  return p;
}
function withFabric(mat: THREE.MeshStandardMaterial, id: FabricId, repeat: number, normalScale: number) {
  fabricMaps(id)
    .then(({ normal, roughness }) => {
      const n = normal.clone();
      const r = roughness.clone();
      n.repeat.set(repeat, repeat);
      r.repeat.set(repeat, repeat);
      n.needsUpdate = r.needsUpdate = true;
      mat.normalMap = n;
      mat.normalScale.set(normalScale, normalScale);
      mat.roughnessMap = r;
      mat.needsUpdate = true;
    })
    .catch(() => {
      /* keep the plain material */
    });
  return mat;
}

/** Polished (low roughness) or satin (higher roughness) metal. A thin clearcoat adds the crisp top highlight. */
export function metal(lib: Lib, color: THREE.Color, roughness: number, envIntensity = 1.0): THREE.MeshStandardMaterial {
  const o = { color, metalness: 1, roughness, envMapIntensity: envIntensity };
  return lib.quality === 'high' ? physical({ ...o, clearcoat: 0.12, clearcoatRoughness: 0.06 }) : standard(o);
}

/** Pearl: a white-cream dielectric with a mirror-like coat and a faint rose and green orient (iridescence). */
export function pearl(lib: Lib, color: THREE.Color, sheen: THREE.Color): THREE.MeshStandardMaterial {
  if (lib.quality === 'low') return standard({ color, roughness: 0.22, metalness: 0.0, envMapIntensity: 1.25 });
  return physical({
    color,
    roughness: 0.28,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    iridescence: 0.55,
    iridescenceIOR: 1.6,
    iridescenceThicknessMinimum: 200,
    iridescenceThicknessMaximum: 420,
    sheen: 0.25,
    sheenColor: sheen,
    sheenRoughness: 0.4,
    envMapIntensity: 1.25,
  });
}

/** A clear stone: faceted geometry (flat shading) and a high-index dielectric, so the studio strips sparkle in it. */
export function gem(lib: Lib): THREE.MeshStandardMaterial {
  if (lib.quality === 'low')
    return standard({ color: new THREE.Color(0.96, 0.97, 1.0), roughness: 0.03, metalness: 1, flatShading: true, envMapIntensity: 1.6 });
  return physical({
    color: new THREE.Color(1, 1, 1),
    roughness: 0.0,
    metalness: 0.0,
    ior: 2.42,
    specularIntensity: 1,
    clearcoat: 1,
    clearcoatRoughness: 0,
    iridescence: 0.3,
    iridescenceIOR: 2.0,
    iridescenceThicknessMinimum: 300,
    iridescenceThicknessMaximum: 600,
    flatShading: true,
    envMapIntensity: 3.2,
  });
}

/** Velvet: very rough, deep base colour, with a bright sheen that only shows where the pile turns away. */
export function velvet(lib: Lib, color: THREE.Color, sheen: THREE.Color): THREE.MeshStandardMaterial {
  if (lib.quality === 'low') return standard({ color, roughness: 1, metalness: 0, envMapIntensity: 0.5 });
  return withFabric(physical({ color, roughness: 1, metalness: 0, sheen: 1, sheenColor: sheen, sheenRoughness: 0.32, envMapIntensity: 0.45 }), 'velvet', 2, 0.55);
}

export function satin(lib: Lib, color: THREE.Color, sheen: THREE.Color): THREE.MeshStandardMaterial {
  if (lib.quality === 'low') return standard({ color, roughness: 0.34, metalness: 0.6, envMapIntensity: 1 });
  return withFabric(
    physical({
      color,
      roughness: 0.3,
      metalness: 0.55,
      sheen: 0.8,
      sheenColor: sheen,
      sheenRoughness: 0.3,
      clearcoat: 0.2,
      clearcoatRoughness: 0.2,
      envMapIntensity: 1.0,
    }),
    'satin',
    3,
    0.35,
  );
}

export function lacquer(lib: Lib, color: THREE.Color): THREE.MeshStandardMaterial {
  const o = { color, roughness: 0.3, metalness: 0.0, envMapIntensity: 0.9 };
  return lib.quality === 'high' ? physical({ ...o, clearcoat: 1, clearcoatRoughness: 0.05 }) : standard(o);
}

/**
 * Paper. With `foil` (a texture whose green channel scales roughness and blue channel is metalness), the printed
 * gold in the colour map becomes real foil: a metallic, smoother surface that catches the studio and glints when
 * the card or the pointer moves (DESIGN_SYSTEM §1: foil as an asset, not as a glow).
 */
export function paper(lib: Lib, map: THREE.Texture | null, color = new THREE.Color(1, 1, 1), foil: THREE.Texture | null = null): THREE.MeshStandardMaterial {
  const o: THREE.MeshStandardMaterialParameters = {
    color,
    map,
    roughness: 0.86,
    metalness: foil ? 1 : 0,
    metalnessMap: foil,
    roughnessMap: foil,
    envMapIntensity: 0.9,
  };
  return lib.quality === 'high' ? physical({ ...o, sheen: 0.18, sheenColor: new THREE.Color(1, 0.97, 0.92), sheenRoughness: 0.7 }) : standard(o);
}

export function wax(lib: Lib, color: THREE.Color): THREE.MeshStandardMaterial {
  const o = { color, roughness: 0.34, metalness: 0, envMapIntensity: 0.8 };
  return lib.quality === 'high'
    ? physical({ ...o, clearcoat: 0.55, clearcoatRoughness: 0.22, sheen: 0.3, sheenColor: color.clone().offsetHSL(0, 0, 0.25), sheenRoughness: 0.5 })
    : standard(o);
}

/** sRGB hex -> linear THREE.Color (ColorManagement converts automatically). */
export const col = (hex: string) => new THREE.Color(hex);
