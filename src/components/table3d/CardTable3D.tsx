import { useMemo } from 'react';
import { FELT_D, FELT_W, RAIL_W, TABLE_D, TABLE_W } from './geometry';
import { getFeltTexture, getGreekKeyRailTexture } from './textures';

/**
 * 3D 1930s Art Deco Salon Card Table (inspired by *The Poker Saint*):
 * - Matte olive-emerald baize felt with crisp painted white court lines & 3-card slots
 * - Mahogany perimeter rail inlaid with ivory Greek-key meander pattern
 * - Brass inner molding + carved dark mahogany skirt & pedestal legs
 */
export function CardTable3D() {
  const feltTex = useMemo(() => getFeltTexture(), []);
  const railLongTex = useMemo(() => getGreekKeyRailTexture(15, 1), []);
  const railShortTex = useMemo(() => getGreekKeyRailTexture(10, 1), []);

  const railH = 0.08;
  const railY = 0.02;

  return (
    <group>
      {/* Matte olive-emerald felt playing surface at y = 0 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[FELT_W, FELT_D]} />
        <meshStandardMaterial map={feltTex} roughness={0.88} metalness={0.02} />
      </mesh>

      {/* Solid backing slab directly beneath the felt */}
      <mesh position={[0, -0.09, 0]} castShadow receiveShadow>
        <boxGeometry args={[TABLE_W - 0.14, 0.16, TABLE_D - 0.14]} />
        <meshStandardMaterial color="#270e09" roughness={0.55} />
      </mesh>

      {/* 4 Mahogany Greek-Key Perimeter Rails (Front, Back, Left, Right) */}
      {/* Front rail (+Z) */}
      <mesh position={[0, railY, (FELT_D + RAIL_W) / 2]} castShadow receiveShadow>
        <boxGeometry args={[TABLE_W, railH, RAIL_W]} />
        <meshStandardMaterial map={railLongTex} roughness={0.42} metalness={0.08} />
      </mesh>
      {/* Back rail (-Z) */}
      <mesh position={[0, railY, -(FELT_D + RAIL_W) / 2]} castShadow receiveShadow>
        <boxGeometry args={[TABLE_W, railH, RAIL_W]} />
        <meshStandardMaterial map={railLongTex} roughness={0.42} metalness={0.08} />
      </mesh>
      {/* Left rail (-X) */}
      <mesh position={[-(FELT_W + RAIL_W) / 2, railY, 0]} castShadow receiveShadow>
        <boxGeometry args={[RAIL_W, railH, FELT_D]} />
        <meshStandardMaterial map={railShortTex} roughness={0.42} metalness={0.08} />
      </mesh>
      {/* Right rail (+X) */}
      <mesh position={[(FELT_W + RAIL_W) / 2, railY, 0]} castShadow receiveShadow>
        <boxGeometry args={[RAIL_W, railH, FELT_D]} />
        <meshStandardMaterial map={railShortTex} roughness={0.42} metalness={0.08} />
      </mesh>

      {/* Brass corner studs framing the 4 rail corners */}
      {[
        [-TABLE_W / 2 + 0.04, -TABLE_D / 2 + 0.04],
        [TABLE_W / 2 - 0.04, -TABLE_D / 2 + 0.04],
        [-TABLE_W / 2 + 0.04, TABLE_D / 2 - 0.04],
        [TABLE_W / 2 - 0.04, TABLE_D / 2 - 0.04],
      ].map(([cx, cz], i) => (
        <mesh key={i} position={[cx!, railY + 0.005, cz!]}>
          <boxGeometry args={[0.12, railH + 0.012, 0.12]} />
          <meshStandardMaterial color="#d4ab54" metalness={0.82} roughness={0.28} />
        </mesh>
      ))}

      {/* Inner brass trim collar between felt and wood rail */}
      <mesh position={[0, 0.012, FELT_D / 2 + 0.012]}>
        <boxGeometry args={[FELT_W + 0.04, 0.024, 0.024]} />
        <meshStandardMaterial color="#c99f49" metalness={0.78} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.012, -FELT_D / 2 - 0.012]}>
        <boxGeometry args={[FELT_W + 0.04, 0.024, 0.024]} />
        <meshStandardMaterial color="#c99f49" metalness={0.78} roughness={0.3} />
      </mesh>
      <mesh position={[-FELT_W / 2 - 0.012, 0.012, 0]}>
        <boxGeometry args={[0.024, 0.024, FELT_D + 0.04]} />
        <meshStandardMaterial color="#c99f49" metalness={0.78} roughness={0.3} />
      </mesh>
      <mesh position={[FELT_W / 2 + 0.012, 0.012, 0]}>
        <boxGeometry args={[0.024, 0.024, FELT_D + 0.04]} />
        <meshStandardMaterial color="#c99f49" metalness={0.78} roughness={0.3} />
      </mesh>

      {/* Twin fluted mahogany Art Deco pedestal columns + floor plinth */}
      {[-1.25, 1.25].map((x) => (
        <group key={x} position={[x, -0.64, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.26, 0.34, 0.96, 12]} />
            <meshStandardMaterial color="#2a0f0a" roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.46, 0]}>
            <cylinderGeometry args={[0.48, 0.54, 0.08, 12]} />
            <meshStandardMaterial color="#1b0906" roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.41, 0]}>
            <cylinderGeometry args={[0.42, 0.44, 0.03, 12]} />
            <meshStandardMaterial color="#c99f49" metalness={0.78} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
