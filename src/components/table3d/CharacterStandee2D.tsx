import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getCachedMaterial,
  getChairVelvetTexture,
  getSalonChairGeometries,
  isNamedSignaturePersona,
  resolveCharacterPersona,
} from './characterAssets';
import { getCharacter2DSpriteTexture, type FaceExpression } from './characterArt2D';

export type CharacterMood = 'idle' | 'betting' | 'peeking' | 'ready' | 'win' | 'lose';

export interface CharacterSlamReaction {
  id: number;
  role: 'slammer' | 'bystander';
}

export interface CharacterStandee2DProps {
  name: string;
  seatIndex: number;
  inRound: boolean;
  mood: CharacterMood;
  slamReaction?: CharacterSlamReaction | null;
}

// Single shared quad matching 512×780 aspect ratio (waist + seated lap grounded deep in the chair)
const CUTOUT_W = 0.90;
const CUTOUT_H = 1.371;
const CUTOUT_GEO = new THREE.PlaneGeometry(CUTOUT_W, CUTOUT_H);
// Pivot near waist/lap (y = -0.08 in seat space) so leaning tilts naturally from the hips
// while the lower coat/lap extends down to y = -0.396 inside the velvet chair seat!
CUTOUT_GEO.translate(0, CUTOUT_H / 2 - 0.316, 0);

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * HD-2D Transparent Human-Silhouette 1930s Shanghai Character Cutout seated in
 * the 3D mahogany & velvet salon armchair:
 * - True waist-up illustrated human silhouette (NO frame, NO rectangular card)
 * - Live 2D facial expressions reacting to peeking, winning, losing & table slams
 * - Soft camera-facing gaze so left/right seats stay crystal-clear
 * - Only 4 draw calls total per seat (3D chair + 1 transparent sprite quad)
 */
export function CharacterStandee2D({
  name,
  seatIndex,
  inRound,
  mood,
  slamReaction = null,
}: CharacterStandee2DProps) {
  const chairGeos = useMemo(() => getSalonChairGeometries(), []);
  const persona = useMemo(() => resolveCharacterPersona(name, seatIndex), [name, seatIndex]);

  // Brief shocked/focused expression window during a Table Slam
  const [slamExpr, setSlamExpr] = useState<'shocked' | 'focused' | null>(null);
  const lastSlamStateIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!slamReaction || slamReaction.id === lastSlamStateIdRef.current) return;
    lastSlamStateIdRef.current = slamReaction.id;
    setSlamExpr(slamReaction.role === 'slammer' ? 'focused' : 'shocked');
    const t = setTimeout(() => setSlamExpr(null), 700);
    return () => clearTimeout(t);
  }, [slamReaction]);

  const expression: FaceExpression =
    slamExpr ??
    (mood === 'win'
      ? 'happy'
      : mood === 'lose'
        ? 'defeated'
        : mood === 'peeking' || mood === 'betting'
          ? 'focused'
          : 'neutral');

  const mats = useMemo(() => {
    const faded = !inRound;
    const dimLose = mood === 'lose';
    const tex = getCharacter2DSpriteTexture(persona, name, seatIndex, expression);
    const variantKey = isNamedSignaturePersona(name) ? 'sig' : String(Math.abs(seatIndex) % 4);
    const key = `char2d-${persona}-${variantKey}-${expression}-${faded ? 'f' : 's'}-${dimLose ? 'l' : 'n'}`;

    const sprite = getCachedMaterial(key, () =>
      new THREE.MeshStandardMaterial({
        map: tex ?? undefined,
        color: dimLose ? '#b4a59b' : '#ffffff',
        transparent: true,
        alphaTest: 0.12,
        opacity: faded ? 0.45 : 1,
        roughness: 0.56,
        metalness: 0.04,
        emissive: mood === 'win' ? '#4a3310' : '#2a180d',
        emissiveIntensity: mood === 'win' ? 0.24 : dimLose ? 0.05 : 0.14,
        side: THREE.DoubleSide,
      }),
    );

    const chairWood = getCachedMaterial('chair-wood', () =>
      new THREE.MeshStandardMaterial({ color: '#34120c', roughness: 0.44, metalness: 0.06 }),
    );
    const chairVelvet = getCachedMaterial('chair-velvet', () => {
      const vTex = getChairVelvetTexture();
      return new THREE.MeshStandardMaterial({
        color: vTex ? '#ffffff' : '#5b131d',
        map: vTex ?? undefined,
        roughness: 0.84,
        metalness: 0.02,
      });
    });
    const chairGold = getCachedMaterial('gold-char-s', () =>
      new THREE.MeshStandardMaterial({
        color: '#f2cf74',
        metalness: 0.86,
        roughness: 0.22,
        emissive: '#a87014',
        emissiveIntensity: 0.2,
      }),
    );

    return { sprite, chairWood, chairVelvet, chairGold };
  }, [persona, name, seatIndex, expression, inRound, mood]);

  const rootRef = useRef<THREE.Group>(null);
  const cutoutRef = useRef<THREE.Mesh>(null);
  const leanRef = useRef(0);
  const gazeYawRef = useRef(0);
  const slamStartAtRef = useRef<number | null>(null);
  const slamRoleRef = useRef<'slammer' | 'bystander'>('bystander');
  const lastSlamAnimIdRef = useRef<number | null>(null);

  const worldPos = useMemo(() => new THREE.Vector3(), []);
  const worldQuat = useMemo(() => new THREE.Quaternion(), []);
  const parentEuler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);

  if (slamReaction && slamReaction.id !== lastSlamAnimIdRef.current) {
    lastSlamAnimIdRef.current = slamReaction.id;
    slamStartAtRef.current = performance.now();
    slamRoleRef.current = slamReaction.role;
  }

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.05);
    const t = clock.elapsedTime + seatIndex * 1.37;

    let targetLean = 0;
    if (mood === 'betting') targetLean = 0.08;
    else if (mood === 'peeking') targetLean = 0.13;
    else if (mood === 'ready') targetLean = -0.055;
    else if (mood === 'win') targetLean = -0.04;
    else if (mood === 'lose') targetLean = 0.16;

    const k = Math.min(1, dt * 6);
    leanRef.current = THREE.MathUtils.lerp(leanRef.current, targetLean, k);

    // Soft camera-facing gaze so side-seat 2D characters naturally face the player & table
    if (rootRef.current) {
      rootRef.current.getWorldPosition(worldPos);
      rootRef.current.getWorldQuaternion(worldQuat);
      parentEuler.setFromQuaternion(worldQuat, 'YXZ');
      const toCamYaw = Math.atan2(camera.position.x - worldPos.x, camera.position.z - worldPos.z);
      const rel = wrapAngle(toCamYaw - parentEuler.y);
      const targetGaze = THREE.MathUtils.clamp(rel * 0.78, -0.78, 0.78);
      gazeYawRef.current = THREE.MathUtils.lerp(gazeYawRef.current, targetGaze, Math.min(1, dt * 7));
    }

    // Table slam physical reaction
    let slamLeanAdd = 0;
    let slamYAdd = 0;
    let slamRollAdd = 0;
    let slamScaleAdd = 0;
    if (slamStartAtRef.current !== null) {
      const ms = performance.now() - slamStartAtRef.current;
      if (ms >= 0 && ms < 640) {
        const s = ms / 1000;
        const env = Math.exp(-s * 5.4);
        if (slamRoleRef.current === 'slammer') {
          const snap = Math.sin(Math.min(1, ms / 130) * Math.PI * 0.5);
          slamLeanAdd = 0.32 * snap * env;
          slamScaleAdd = 0.06 * env;
        } else {
          const hop = Math.sin(Math.min(1, ms / 220) * Math.PI);
          slamYAdd = 0.09 * hop * env;
          slamLeanAdd = -0.16 * env;
          slamRollAdd = Math.sin(s * 34) * 0.065 * env;
        }
      } else if (ms >= 640) {
        slamStartAtRef.current = null;
      }
    }

    if (cutoutRef.current) {
      const breathe = Math.sin(t * 1.65) * 0.008;
      const winHop = mood === 'win' ? Math.abs(Math.sin(t * 5.2)) * 0.045 : 0;
      const sway =
        mood === 'win'
          ? Math.sin(t * 5.2) * 0.042
          : mood === 'peeking'
            ? Math.sin(t * 2.1) * 0.022
            : Math.sin(t * 0.9) * 0.011;

      cutoutRef.current.position.y = -0.08 + breathe + winHop + slamYAdd;
      cutoutRef.current.rotation.set(leanRef.current + slamLeanAdd, gazeYawRef.current, sway + slamRollAdd);
      const sx = 1 - breathe * 0.8 + slamScaleAdd;
      const sy = 1 + breathe * 1.2 + slamScaleAdd;
      cutoutRef.current.scale.set(sx, sy, 1);
    }
  });

  return (
    <group ref={rootRef}>
      {/* Grounded 3D Art Deco Mahogany & Tufted Velvet Salon Chair */}
      <group position={[0, -0.02, -0.25]}>
        <mesh geometry={chairGeos.chairWoodMerged} material={mats.chairWood} dispose={null} />
        <mesh geometry={chairGeos.chairCushion} material={mats.chairVelvet} dispose={null} />
        <mesh geometry={chairGeos.chairGoldMerged} material={mats.chairGold} dispose={null} />
      </group>

      {/* Transparent 2D Illustrated Human Character Cutout (zero frame, zero background) */}
      <mesh
        ref={cutoutRef}
        geometry={CUTOUT_GEO}
        material={mats.sprite}
        position={[0, -0.08, 0.04]}
        dispose={null}
      />
    </group>
  );
}
