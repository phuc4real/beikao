import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getCachedMaterial,
  getChairVelvetTexture,
  getCharacterGeometries,
  getCharacterPalette,
  getFabricTexture,
  getPleatedShirtTexture,
  resolveCharacterPersona,
  type CharacterPalette,
} from './characterAssets';

export type CharacterMood = 'idle' | 'betting' | 'peeking' | 'ready' | 'win' | 'lose';

export interface CharacterSlamReaction {
  id: number;
  role: 'slammer' | 'bystander';
}

export interface CharacterBust3DProps {
  name: string;
  seatIndex: number;
  inRound: boolean;
  mood: CharacterMood;
  slamReaction?: CharacterSlamReaction | null;
}

/**
 * Stylized 1930s Shanghai / Art Deco 3D character bust seated in an arched
 * mahogany & tufted velvet salon armchair.
 *
 * Uses pre-merged static sub-geometries per material (~15 draw calls/seat and
 * only 2 shadow casters) so 4–16 player tables stay smoothly above 30fps even
 * on integrated office-laptop GPUs.
 */
export function CharacterBust3D({ name, seatIndex, inRound, mood, slamReaction = null }: CharacterBust3DProps) {
  const geos = useMemo(() => getCharacterGeometries(), []);
  const persona = useMemo(() => resolveCharacterPersona(name, seatIndex), [name, seatIndex]);
  const palette = useMemo(() => getCharacterPalette(persona, name, seatIndex), [persona, name, seatIndex]);
  const mats = useMemo(() => buildCharacterMaterials(palette, !inRound), [palette, inRound]);

  const bustRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const eyesRef = useRef<THREE.Group>(null);
  const browLeftRef = useRef<THREE.Mesh>(null);
  const browRightRef = useRef<THREE.Mesh>(null);
  const armsRef = useRef<THREE.Group>(null);

  const leanRef = useRef(0);
  const headPitchRef = useRef(0);
  const headYawRef = useRef(0);
  const headRollRef = useRef(0);
  const armLiftRef = useRef(0);
  const slamStartAtRef = useRef<number | null>(null);
  const slamRoleRef = useRef<'slammer' | 'bystander'>('bystander');
  const lastSlamIdRef = useRef<number | null>(null);

  if (slamReaction && slamReaction.id !== lastSlamIdRef.current) {
    lastSlamIdRef.current = slamReaction.id;
    slamStartAtRef.current = performance.now();
    slamRoleRef.current = slamReaction.role;
  }

  useFrame(({ clock }, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.05);
    const t = clock.elapsedTime + seatIndex * 1.47;

    let targetLean = 0;
    let targetHeadPitch = 0;
    let targetHeadYaw = Math.sin(t * 0.42) * 0.075 + Math.sin(t * 0.19 + 1.2) * 0.045;
    let targetHeadRoll = Math.sin(t * 0.31) * 0.025;
    let targetArmLift = 0;
    let targetBrowTilt = 0;

    if (mood === 'betting') {
      targetLean = 0.08;
      targetHeadPitch = 0.05;
      targetArmLift = 0.012;
    } else if (mood === 'peeking') {
      targetLean = 0.135;
      targetHeadPitch = 0.15 + Math.sin(t * 1.7) * 0.025;
      targetHeadYaw = Math.sin(t * 0.85) * 0.05;
      targetHeadRoll = Math.sin(t * 0.65) * 0.035;
      targetArmLift = 0.018;
      targetBrowTilt = -0.07;
    } else if (mood === 'ready') {
      targetLean = -0.065;
      targetHeadPitch = -0.035;
      targetHeadYaw = Math.sin(t * 0.55) * 0.13;
      targetBrowTilt = 0.03;
    } else if (mood === 'win') {
      targetLean = -0.05;
      targetHeadPitch = -0.04 + Math.sin(t * 6.0) * 0.085;
      targetHeadYaw = Math.sin(t * 2.8) * 0.09;
      targetArmLift = 0.035 + Math.abs(Math.sin(t * 5.2)) * 0.025;
      targetBrowTilt = 0.09;
    } else if (mood === 'lose') {
      targetLean = 0.19;
      targetHeadPitch = 0.22;
      targetHeadYaw = Math.sin(t * 1.6) * 0.09;
      targetHeadRoll = 0.055;
      targetArmLift = -0.012;
      targetBrowTilt = 0.08;
    }

    const k = Math.min(1, dt * 5.5);
    leanRef.current = THREE.MathUtils.lerp(leanRef.current, targetLean, k);
    headPitchRef.current = THREE.MathUtils.lerp(headPitchRef.current, targetHeadPitch, k);
    headYawRef.current = THREE.MathUtils.lerp(headYawRef.current, targetHeadYaw, k);
    headRollRef.current = THREE.MathUtils.lerp(headRollRef.current, targetHeadRoll, k);
    armLiftRef.current = THREE.MathUtils.lerp(armLiftRef.current, targetArmLift, k);

    // Expressive table-slam reaction (slammer lunges forward; bystanders flinch back in shock!)
    let slamLeanAdd = 0;
    let slamYAdd = 0;
    let slamArmAdd = 0;
    let slamHeadPitchAdd = 0;
    let slamBrowAdd = 0;
    let slamEyeWide = 1;
    if (slamStartAtRef.current !== null) {
      const slamMs = performance.now() - slamStartAtRef.current;
      if (slamMs >= 0 && slamMs < 680) {
        const s = slamMs / 1000;
        const env = Math.exp(-s * 5.2);
        const snap = Math.sin(Math.min(1, slamMs / 140) * Math.PI * 0.5);
        if (slamRoleRef.current === 'slammer') {
          slamLeanAdd = 0.30 * snap * env;
          slamArmAdd = -0.075 * snap * env;
          slamHeadPitchAdd = 0.14 * snap * env;
          slamBrowAdd = -0.14 * env;
        } else {
          // Shocked jolt backward + arms jump slightly!
          const jolt = Math.sin(Math.min(1, slamMs / 180) * Math.PI);
          slamLeanAdd = -0.16 * env;
          slamYAdd = 0.042 * jolt * env;
          slamArmAdd = 0.055 * jolt * env;
          slamHeadPitchAdd = -0.15 * env;
          slamBrowAdd = 0.14 * env;
          slamEyeWide = 1 + 0.28 * env;
        }
      } else if (slamMs >= 680) {
        slamStartAtRef.current = null;
      }
    }

    const breathe = Math.sin(t * 1.55) * 0.0085;
    const winBounce = mood === 'win' ? Math.abs(Math.sin(t * 5.2)) * 0.028 : 0;

    if (bustRef.current) {
      bustRef.current.position.y = -0.10 + breathe + winBounce + slamYAdd;
      bustRef.current.rotation.x = leanRef.current + slamLeanAdd;
    }
    if (headRef.current) {
      headRef.current.rotation.set(headPitchRef.current + slamHeadPitchAdd, headYawRef.current, headRollRef.current);
    }
    if (armsRef.current) {
      armsRef.current.position.y = armLiftRef.current + breathe * 0.4 + slamArmAdd;
    }

    const blinkCycle = (t * 0.24 + (seatIndex % 5) * 0.37) % 1;
    let eyeScaleY = 1;
    if (slamEyeWide > 1.02) {
      eyeScaleY = slamEyeWide;
    } else if (blinkCycle > 0.965) {
      const p = (blinkCycle - 0.965) / 0.035;
      eyeScaleY = 1 - Math.sin(p * Math.PI) * 0.88;
    } else if (mood === 'lose') {
      eyeScaleY = 0.82;
    }
    if (eyesRef.current) eyesRef.current.scale.y = eyeScaleY;

    if (browLeftRef.current) {
      browLeftRef.current.rotation.z = THREE.MathUtils.lerp(
        browLeftRef.current.rotation.z,
        targetBrowTilt + slamBrowAdd,
        Math.min(1, dt * 10),
      );
    }
    if (browRightRef.current) {
      browRightRef.current.rotation.z = THREE.MathUtils.lerp(
        browRightRef.current.rotation.z,
        -(targetBrowTilt + slamBrowAdd),
        Math.min(1, dt * 10),
      );
    }
  });

  const feminine = persona === 'phung_trinh_trinh';
  const isBoss = persona === 'dinh_luc';
  const hasScarf = persona === 'hua_van_cuong';
  const maleGoldGeo =
    persona === 'cao_tien'
      ? geos.goldCaoTienMerged
      : isBoss
        ? geos.goldDinhLucMerged
        : geos.goldMaleBaseMerged;

  const hairGeo = feminine
    ? geos.hairLadyMerged
    : isBoss
      ? geos.hairBossMerged
      : geos.hairGentlemanMerged;

  return (
    <group>
      {/* Ornate 1930s Art Deco Arched Mahogany & Tufted Velvet Salon Chair (3 draw calls) */}
      <group position={[0, -0.02, -0.25]}>
        <mesh geometry={geos.chairWoodMerged} material={mats.chairWood} dispose={null} />
        <mesh geometry={geos.chairCushion} material={mats.chairVelvet} dispose={null} />
        <mesh geometry={geos.chairGoldMerged} material={mats.gold} dispose={null} />
      </group>

      {/* Waist-pivoted Animated Character Bust */}
      <group ref={bustRef} position={[0, -0.10, 0]}>
        {feminine ? (
          <>
            {/* Merged Qipao bodice + Mandarin collar + cap sleeves (1 draw call) */}
            <mesh geometry={geos.qipaoMerged} material={mats.suit} castShadow dispose={null} />
            {/* Merged gold brocade trim, diagonal placket, frog buttons & wrist bangle (1 draw call) */}
            <mesh geometry={geos.goldQipaoMerged} material={mats.gold} dispose={null} />
            {/* Merged slender bare arms & graceful hands (1 draw call) */}
            <group ref={armsRef}>
              <mesh geometry={geos.armsHandsFemaleMerged} material={mats.skin} dispose={null} />
            </group>
          </>
        ) : (
          <>
            {/* Tailored jacket torso + shirt + lapels + neckwear + scarf + gold accents */}
            <mesh geometry={geos.torsoMale} material={mats.suit} castShadow dispose={null} />
            <mesh geometry={geos.shirtMaleMerged} material={mats.shirt} dispose={null} />
            <mesh
              geometry={hasScarf ? geos.lapelShawlMerged : geos.lapelPeakMerged}
              material={mats.lapel}
              dispose={null}
            />
            <mesh
              geometry={isBoss ? geos.necktieMerged : geos.bowTieMerged}
              material={mats.tie}
              dispose={null}
            />
            {hasScarf && <mesh geometry={geos.scarfMerged} material={mats.scarf} dispose={null} />}
            <mesh geometry={maleGoldGeo} material={mats.gold} dispose={null} />

            {/* Merged sleeves, cuffs & poised hands (3 draw calls) */}
            <group ref={armsRef}>
              <mesh geometry={geos.armsMaleMerged} material={mats.suit} dispose={null} />
              <mesh geometry={geos.cuffsMaleMerged} material={mats.shirt} dispose={null} />
              <mesh geometry={geos.handsMaleMerged} material={mats.skin} dispose={null} />
            </group>
          </>
        )}

        {/* Smooth Anatomical Neck */}
        <mesh
          geometry={feminine ? geos.neckFemale : geos.neckMale}
          material={mats.skin}
          position={[0, 0.485, 0.014]}
          dispose={null}
        />

        {/* Skull-base Pivoted Animated Head */}
        <group ref={headRef} position={[0, 0.545, 0.020]}>
          <group position={[0, 0.135, 0]}>
            {/* Merged sculpted head + ears + nose (1 draw call, castShadow) */}
            <mesh
              geometry={feminine ? geos.headSkinFemaleMerged : geos.headSkinMaleMerged}
              material={mats.skin}
              castShadow
              dispose={null}
            />

            {/* Paired blinking eyes (pivoted at eye level y = 0.014) */}
            <group ref={eyesRef} position={[0, 0.014, 0]}>
              <group position={[0, -0.014, 0]}>
                <mesh
                  geometry={feminine ? geos.eyesScleraFemale : geos.eyesScleraMale}
                  material={mats.sclera}
                  dispose={null}
                />
                <mesh
                  geometry={feminine ? geos.eyesIrisFemale : geos.eyesIrisMale}
                  material={mats.iris}
                  dispose={null}
                />
                <mesh
                  geometry={feminine ? geos.eyesGlintFemale : geos.eyesGlintMale}
                  material={mats.glint}
                  dispose={null}
                />
                <mesh
                  geometry={feminine ? geos.eyesLidFemale : geos.eyesLidMale}
                  material={mats.lash}
                  dispose={null}
                />
              </group>
            </group>

            {/* Expressive Sculpted Eyebrows */}
            <mesh
              ref={browLeftRef}
              geometry={feminine ? geos.browLeftFemale : geos.browLeftMale}
              material={mats.hair}
              position={[0, 0, feminine ? 0.002 : 0.011]}
              dispose={null}
            />
            <mesh
              ref={browRightRef}
              geometry={feminine ? geos.browRightFemale : geos.browRightMale}
              material={mats.hair}
              position={[0, 0, feminine ? 0.002 : 0.011]}
              dispose={null}
            />

            {/* Sculpted Lips */}
            <mesh
              geometry={feminine ? geos.lipsFemale : geos.lipsMale}
              material={mats.lip}
              position={[0, 0, feminine ? -0.002 : 0.008]}
              dispose={null}
            />

            {/* Merged Persona Hair (includes mustache for Đinh Lực, finger-waves for Phùng Trình Trình) */}
            <mesh geometry={hairGeo} material={mats.hair} dispose={null} />

            {/* Persona Signature Accessories */}
            {feminine && (
              <>
                <mesh geometry={geos.earringStudsMerged} material={mats.gold} dispose={null} />
                <mesh geometry={geos.earringPearlsMerged} material={mats.pearl} dispose={null} />
              </>
            )}

            {isBoss && (
              <group position={[0, 0.125, -0.006]} rotation={[-0.06, 0.04, 0.04]}>
                <mesh geometry={geos.fedoraFeltMerged} material={mats.hat} dispose={null} />
                <mesh geometry={geos.fedoraBand} material={mats.hatBand} dispose={null} />
                <mesh geometry={geos.fedoraPin} material={mats.gold} dispose={null} />
              </group>
            )}

            {hasScarf && (
              <>
                <mesh geometry={geos.glassesFrameMerged} material={mats.gold} dispose={null} />
                <mesh geometry={geos.glassesLensesMerged} material={mats.lens} dispose={null} />
              </>
            )}
          </group>
        </group>
      </group>
    </group>
  );
}

// ── Cached Material Builder ───────────────────────────────────────────────────

interface CharacterMaterials {
  suit: THREE.MeshStandardMaterial;
  lapel: THREE.MeshStandardMaterial;
  shirt: THREE.MeshStandardMaterial;
  tie: THREE.MeshStandardMaterial;
  scarf: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  lip: THREE.MeshStandardMaterial;
  hat: THREE.MeshStandardMaterial;
  hatBand: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  pearl: THREE.MeshStandardMaterial;
  sclera: THREE.MeshStandardMaterial;
  iris: THREE.MeshStandardMaterial;
  glint: THREE.MeshBasicMaterial;
  lash: THREE.MeshStandardMaterial;
  lens: THREE.MeshStandardMaterial;
  chairWood: THREE.MeshStandardMaterial;
  chairVelvet: THREE.MeshStandardMaterial;
}

function buildCharacterMaterials(p: CharacterPalette, faded: boolean): CharacterMaterials {
  const f = faded ? 'f' : 's';
  const opacity = faded ? 0.45 : 1;
  const fabricStyle = p.isQipao ? 'qipao' : p.hasPinstripe ? 'pinstripe' : 'tux';

  const suit = getCachedMaterial(`suit-${fabricStyle}-${p.suit}-${f}`, () => {
    const tex = getFabricTexture(p.suit, fabricStyle);
    return new THREE.MeshStandardMaterial({
      color: tex ? '#ffffff' : p.suit,
      map: tex ?? undefined,
      roughness: p.isQipao ? 0.36 : 0.68,
      metalness: p.isQipao ? 0.14 : 0.04,
      opacity,
      transparent: faded,
    });
  });

  const lapel = getCachedMaterial(`lapel-${p.lapel}-${p.hasPinstripe ? 'p' : 's'}-${f}`, () => {
    const tex = p.hasPinstripe ? getFabricTexture(p.lapel, 'pinstripe') : null;
    return new THREE.MeshStandardMaterial({
      color: tex ? '#ffffff' : p.lapel,
      map: tex ?? undefined,
      roughness: p.hasPinstripe ? 0.64 : 0.28,
      metalness: p.hasPinstripe ? 0.04 : 0.18,
      opacity,
      transparent: faded,
    });
  });

  const shirt = getCachedMaterial(`shirt-${f}`, () => {
    const tex = getPleatedShirtTexture();
    return new THREE.MeshStandardMaterial({
      color: '#fbf6ec',
      map: tex ?? undefined,
      roughness: 0.48,
      opacity,
      transparent: faded,
    });
  });

  const tie = getCachedMaterial(`tie-${p.tie}-${f}`, () => new THREE.MeshStandardMaterial({
    color: p.tie,
    roughness: 0.32,
    metalness: 0.12,
    opacity,
    transparent: faded,
  }));

  const scarf = getCachedMaterial(`scarf-${p.scarf}-${f}`, () => new THREE.MeshStandardMaterial({
    color: p.scarf,
    roughness: 0.38,
    metalness: 0.06,
    emissive: '#3a2b18',
    emissiveIntensity: 0.06,
    opacity,
    transparent: faded,
  }));

  const skin = getCachedMaterial(`skin-${p.skin}-${f}`, () => new THREE.MeshStandardMaterial({
    color: p.skin,
    roughness: 0.48,
    metalness: 0.01,
    emissive: '#6e3820',
    emissiveIntensity: 0.14,
    opacity,
    transparent: faded,
  }));

  const hair = getCachedMaterial(`hair-${p.hair}-${f}`, () => new THREE.MeshStandardMaterial({
    color: p.hair,
    roughness: 0.28,
    metalness: 0.16,
    opacity,
    transparent: faded,
  }));

  const lip = getCachedMaterial(`lip-${p.lip}-${f}`, () => new THREE.MeshStandardMaterial({
    color: p.lip,
    roughness: p.isQipao ? 0.28 : 0.56,
    metalness: p.isQipao ? 0.08 : 0.0,
    opacity,
    transparent: faded,
  }));

  const hat = getCachedMaterial(`hat-${p.hat}-${f}`, () => new THREE.MeshStandardMaterial({
    color: p.hat,
    roughness: 0.78,
    metalness: 0.02,
    opacity,
    transparent: faded,
  }));

  const hatBand = getCachedMaterial(`hatband-${p.hatBand}-${f}`, () => new THREE.MeshStandardMaterial({
    color: p.hatBand,
    roughness: 0.34,
    metalness: 0.14,
    opacity,
    transparent: faded,
  }));

  const gold = getCachedMaterial(`gold-char-${f}`, () => new THREE.MeshStandardMaterial({
    color: '#f2cf74',
    metalness: 0.86,
    roughness: 0.22,
    emissive: '#a87014',
    emissiveIntensity: 0.2,
    opacity,
    transparent: faded,
  }));

  const pearl = getCachedMaterial(`pearl-${f}`, () => new THREE.MeshStandardMaterial({
    color: '#faf4e8',
    roughness: 0.16,
    metalness: 0.18,
    emissive: '#fff4d6',
    emissiveIntensity: 0.12,
    opacity,
    transparent: faded,
  }));

  const sclera = getCachedMaterial(`sclera-${f}`, () => new THREE.MeshStandardMaterial({
    color: '#f4ede0',
    roughness: 0.24,
    opacity,
    transparent: faded,
  }));

  const iris = getCachedMaterial(`iris-${f}`, () => new THREE.MeshStandardMaterial({
    color: '#1c120d',
    roughness: 0.14,
    metalness: 0.1,
    opacity,
    transparent: faded,
  }));

  const glint = getCachedMaterial('eye-glint', () => new THREE.MeshBasicMaterial({
    color: '#fffbf0',
  }));

  const lash = getCachedMaterial(`lash-${f}`, () => new THREE.MeshStandardMaterial({
    color: '#1a110e',
    roughness: 0.42,
    opacity,
    transparent: faded,
  }));

  const lens = getCachedMaterial(`glasses-lens-${f}`, () => new THREE.MeshStandardMaterial({
    color: '#e8dfc4',
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: faded ? 0.12 : 0.26,
    side: THREE.DoubleSide,
  }));

  const chairWood = getCachedMaterial('chair-wood', () => new THREE.MeshStandardMaterial({
    color: '#34120c',
    roughness: 0.44,
    metalness: 0.06,
  }));

  const chairVelvet = getCachedMaterial('chair-velvet', () => {
    const tex = getChairVelvetTexture();
    return new THREE.MeshStandardMaterial({
      color: tex ? '#ffffff' : '#5b131d',
      map: tex ?? undefined,
      roughness: 0.84,
      metalness: 0.02,
    });
  });

  return {
    suit,
    lapel,
    shirt,
    tie,
    scarf,
    skin,
    hair,
    lip,
    hat,
    hatBand,
    gold,
    pearl,
    sclera,
    iris,
    glint,
    lash,
    lens,
    chairWood,
    chairVelvet,
  };
}
