import { useMemo } from 'react';
import * as THREE from 'three';
import { FELT_D, FELT_W, RAIL_W, TABLE_D, TABLE_W } from './geometry';
import { getFeltTexture, getGreekKeyRailTexture } from './textures';
import { mergeStaticParts } from './characterAssets';

const RAIL_H = 0.08;
const RAIL_Y = 0.02;

interface TableStaticGeos {
  woodBodyMerged: THREE.BufferGeometry;
  brassMerged: THREE.BufferGeometry;
}

let cachedTableGeos: TableStaticGeos | null = null;
function getTableStaticGeos(): TableStaticGeos {
  if (cachedTableGeos) return cachedTableGeos;

  const backing = new THREE.BoxGeometry(TABLE_W - 0.14, 0.16, TABLE_D - 0.14);
  const col = new THREE.CylinderGeometry(0.26, 0.34, 0.96, 10);
  const plinth = new THREE.CylinderGeometry(0.48, 0.54, 0.08, 10);

  const woodBodyMerged = mergeStaticParts([
    { geo: backing, pos: [0, -0.09, 0] },
    { geo: col, pos: [-1.25, -0.64, 0] },
    { geo: col, pos: [1.25, -0.64, 0] },
    { geo: plinth, pos: [-1.25, -1.10, 0] },
    { geo: plinth, pos: [1.25, -1.10, 0] },
  ]);
  backing.dispose();
  col.dispose();
  plinth.dispose();

  const corner = new THREE.BoxGeometry(0.12, RAIL_H + 0.012, 0.12);
  const trimLong = new THREE.BoxGeometry(FELT_W + 0.04, 0.024, 0.024);
  const trimShort = new THREE.BoxGeometry(0.024, 0.024, FELT_D + 0.04);
  const baseRing = new THREE.CylinderGeometry(0.42, 0.44, 0.03, 10);

  const brassMerged = mergeStaticParts([
    { geo: corner, pos: [-TABLE_W / 2 + 0.04, RAIL_Y + 0.005, -TABLE_D / 2 + 0.04] },
    { geo: corner, pos: [TABLE_W / 2 - 0.04, RAIL_Y + 0.005, -TABLE_D / 2 + 0.04] },
    { geo: corner, pos: [-TABLE_W / 2 + 0.04, RAIL_Y + 0.005, TABLE_D / 2 - 0.04] },
    { geo: corner, pos: [TABLE_W / 2 - 0.04, RAIL_Y + 0.005, TABLE_D / 2 - 0.04] },
    { geo: trimLong, pos: [0, 0.012, FELT_D / 2 + 0.012] },
    { geo: trimLong, pos: [0, 0.012, -FELT_D / 2 - 0.012] },
    { geo: trimShort, pos: [-FELT_W / 2 - 0.012, 0.012, 0] },
    { geo: trimShort, pos: [FELT_W / 2 + 0.012, 0.012, 0] },
    { geo: baseRing, pos: [-1.25, -1.05, 0] },
    { geo: baseRing, pos: [1.25, -1.05, 0] },
  ]);
  corner.dispose();
  trimLong.dispose();
  trimShort.dispose();
  baseRing.dispose();

  cachedTableGeos = { woodBodyMerged, brassMerged };
  return cachedTableGeos;
}

const FELT_GEO = new THREE.PlaneGeometry(FELT_W, FELT_D);
const RAIL_LONG_GEO = new THREE.BoxGeometry(TABLE_W, RAIL_H, RAIL_W);
const RAIL_SHORT_GEO = new THREE.BoxGeometry(RAIL_W, RAIL_H, FELT_D);
const WOOD_BODY_MAT = new THREE.MeshStandardMaterial({ color: '#270e09', roughness: 0.55 });
const BRASS_TABLE_MAT = new THREE.MeshStandardMaterial({ color: '#d0a750', metalness: 0.8, roughness: 0.28 });

/**
 * 3D 1930s Art Deco Salon Card Table (consolidated to just 7 draw calls total!).
 */
export function CardTable3D() {
  const feltTex = useMemo(() => getFeltTexture(), []);
  const railLongTex = useMemo(() => getGreekKeyRailTexture(15, 1), []);
  const railShortTex = useMemo(() => getGreekKeyRailTexture(10, 1), []);
  const staticGeos = useMemo(() => getTableStaticGeos(), []);

  return (
    <group>
      {/* Matte olive-emerald felt playing surface at y = 0 */}
      <mesh geometry={FELT_GEO} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow dispose={null}>
        <meshStandardMaterial map={feltTex} roughness={0.88} metalness={0.02} />
      </mesh>

      {/* Merged backing slab + twin fluted pedestals + floor plinths (1 draw call) */}
      <mesh geometry={staticGeos.woodBodyMerged} material={WOOD_BODY_MAT} dispose={null} />

      {/* Merged brass corner studs + inner trim collar + pedestal rings (1 draw call) */}
      <mesh geometry={staticGeos.brassMerged} material={BRASS_TABLE_MAT} dispose={null} />

      {/* 4 Mahogany Greek-Key Perimeter Rails */}
      <mesh geometry={RAIL_LONG_GEO} position={[0, RAIL_Y, (FELT_D + RAIL_W) / 2]} receiveShadow dispose={null}>
        <meshStandardMaterial map={railLongTex} roughness={0.42} metalness={0.08} />
      </mesh>
      <mesh geometry={RAIL_LONG_GEO} position={[0, RAIL_Y, -(FELT_D + RAIL_W) / 2]} receiveShadow dispose={null}>
        <meshStandardMaterial map={railLongTex} roughness={0.42} metalness={0.08} />
      </mesh>
      <mesh geometry={RAIL_SHORT_GEO} position={[-(FELT_W + RAIL_W) / 2, RAIL_Y, 0]} receiveShadow dispose={null}>
        <meshStandardMaterial map={railShortTex} roughness={0.42} metalness={0.08} />
      </mesh>
      <mesh geometry={RAIL_SHORT_GEO} position={[(FELT_W + RAIL_W) / 2, RAIL_Y, 0]} receiveShadow dispose={null}>
        <meshStandardMaterial map={railShortTex} roughness={0.42} metalness={0.08} />
      </mesh>
    </group>
  );
}
