import { describe, expect, it } from 'vitest';
import {
  getCharacterGeometries,
  getCharacterPalette,
  resolveCharacterPersona,
} from './characterAssets';

describe('characterAssets', () => {
  it('maps the 4 signature 1930s Shanghai personas accurately (case-insensitive)', () => {
    expect(resolveCharacterPersona('Cao Tiến', 0)).toBe('cao_tien');
    expect(resolveCharacterPersona('Hứa Văn Cường', 1)).toBe('hua_van_cuong');
    expect(resolveCharacterPersona('Phùng Trình Trình', 2)).toBe('phung_trinh_trinh');
    expect(resolveCharacterPersona('Đinh Lực', 3)).toBe('dinh_luc');
    expect(resolveCharacterPersona('  phùng trình trình ', 0)).toBe('phung_trinh_trinh');
  });

  it('deterministically resolves arbitrary player names to one of the 4 personas', () => {
    const a = resolveCharacterPersona('Long Ngũ', 4);
    const b = resolveCharacterPersona('Long Ngũ', 0);
    expect(a).toBe(b);
    expect(['cao_tien', 'hua_van_cuong', 'phung_trinh_trinh', 'dinh_luc']).toContain(a);
  });

  it('produces signature palettes matching qipao and pinstripe archetypes', () => {
    const phung = getCharacterPalette('phung_trinh_trinh', 'Phùng Trình Trình', 2);
    expect(phung.isQipao).toBe(true);
    expect(phung.hasPinstripe).toBe(false);

    const dinh = getCharacterPalette('dinh_luc', 'Đinh Lực', 1);
    expect(dinh.isQipao).toBe(false);
    expect(dinh.hasPinstripe).toBe(true);
  });

  it('builds every procedural 3D character geometry with finite positions and normals', () => {
    const geos = getCharacterGeometries();
    const entries = Object.entries(geos);
    expect(entries.length).toBeGreaterThan(40);

    for (const [name, geo] of entries) {
      const pos = geo.attributes.position;
      expect(pos, `${name} should have position attribute`).toBeDefined();
      expect(pos!.count, `${name} should have vertices`).toBeGreaterThan(0);

      for (let i = 0; i < pos!.count; i++) {
        expect(Number.isFinite(pos!.getX(i)), `${name} vertex ${i} x`).toBe(true);
        expect(Number.isFinite(pos!.getY(i)), `${name} vertex ${i} y`).toBe(true);
        expect(Number.isFinite(pos!.getZ(i)), `${name} vertex ${i} z`).toBe(true);
      }

      const norm = geo.attributes.normal;
      expect(norm, `${name} should have normals`).toBeDefined();
      for (let i = 0; i < norm!.count; i++) {
        expect(Number.isFinite(norm!.getX(i)), `${name} normal ${i} x`).toBe(true);
        expect(Number.isFinite(norm!.getY(i)), `${name} normal ${i} y`).toBe(true);
        expect(Number.isFinite(norm!.getZ(i)), `${name} normal ${i} z`).toBe(true);
      }
    }

    // Keep merged character meshes lean for integrated laptop GPUs (< 3,500 tris per merged piece)
    const triCount = (g: { index: { count: number } | null; attributes: { position?: { count: number } } }) =>
      g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
    expect(triCount(geos.headSkinMaleMerged)).toBeLessThan(1500);
    expect(triCount(geos.qipaoMerged)).toBeLessThan(2000);
    expect(triCount(geos.chairWoodMerged)).toBeLessThan(1500);
    expect(triCount(geos.specSuitMerged)).toBeLessThan(1800);
  });
});
