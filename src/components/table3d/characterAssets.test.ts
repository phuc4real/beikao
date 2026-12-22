import { describe, expect, it } from 'vitest';
import {
  getCharacterPalette,
  getSalonChairGeometries,
  resolveCharacterPersona,
} from './characterAssets';
import { dealer3DPose, seat3DPose } from './geometry';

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

  it('builds merged 3D salon chair geometries with finite positions, normals, and lean triangle budgets', () => {
    const geos = getSalonChairGeometries();
    const entries = Object.entries(geos);
    expect(entries.length).toBe(3);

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

    const triCount = (g: { index: { count: number } | null; attributes: { position?: { count: number } } }) =>
      g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
    expect(triCount(geos.chairWoodMerged)).toBeLessThan(1500);
    expect(triCount(geos.chairCushion)).toBeLessThan(1500);
    expect(triCount(geos.chairGoldMerged)).toBeLessThan(1000);
  });

  it('positions the standing female dealer cleanly clear of all opponent seats for 1–15 opponents', () => {
    for (let count = 1; count <= 15; count++) {
      const dealer = dealer3DPose(count, false);
      for (let i = 0; i < count; i++) {
        const seat = seat3DPose(i, count);
        const dist = Math.hypot(
          dealer.dealerPos[0] - seat.seatPos[0],
          dealer.dealerPos[2] - seat.seatPos[2],
        );
        expect(dist, `dealer vs seat ${i}/${count} distance`).toBeGreaterThan(0.5);
      }
    }
  });
});
