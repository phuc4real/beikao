import { Component, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Stage } from '@/components/Stage';
import { SalonRoom3D } from '@/components/table3d/SalonRoom3D';
import { CardTable3D } from '@/components/table3d/CardTable3D';
import { DeckShoe3D } from '@/components/table3d/DeckShoe3D';
import { CARD_H, CARD_T, CARD_W } from '@/components/table3d/geometry';
import { getCardBackTexture, getCardFaceTexture } from '@/components/table3d/textures';
import type { Card } from '@/features/cao';
import { usePrefs } from '@/utils/prefs';

const HERO_CARDS: readonly Card[] = [
  { rank: 'A', suit: 'D' },
  { rank: 'K', suit: 'H' },
  { rank: 'Q', suit: 'D' },
];

/**
 * Lazy-loaded live 3D 1930s Shanghai salon backdrop for the Main Menu.
 * Frames the mahogany table + floating gilded trio comfortably inside the open
 * right 65% of the viewport while a smooth lacquer gradient anchors the left rail.
 */
export function HomeBackdrop3D({ onWebGLFallback }: { onWebGLFallback?: () => void }) {
  return (
    <HomeBackdropErrorBoundary onError={onWebGLFallback}>
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
        <Canvas
          dpr={[1, 1.75]}
          camera={{ position: [1.15, 1.95, 4.15], fov: 40, near: 0.1, far: 40 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <color attach="background" args={['#120405']} />
          <fog attach="fog" args={['#1a0708', 7.2, 18.5]} />
          <HomeSceneContent />
        </Canvas>
        {/* Architectural vignette: deep lacquer on left rail, crisp warm window on right */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(14,4,5,0.92) 0%, rgba(14,4,5,0.72) 26%, rgba(14,4,5,0.14) 54%, rgba(14,4,5,0.34) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(65% 60% at 68% 48%, rgba(255,214,130,0.08) 0%, rgba(12,3,4,0.38) 100%)',
          }}
        />
      </div>
    </HomeBackdropErrorBoundary>
  );
}

function HomeSceneContent() {
  const cardBack = usePrefs((s) => s.cardBack);
  // Look slightly left of origin so the table & golden hero cards sit harmoniously in the right stage
  const camTarget = useMemo(() => new THREE.Vector3(-0.95, 0.34, -0.25), []);

  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime;
    camera.position.set(
      1.05 + Math.sin(t * 0.14) * 0.52,
      1.92 + Math.sin(t * 0.1) * 0.1,
      4.1 + Math.cos(t * 0.14) * 0.24,
    );
    camera.lookAt(camTarget);
  });

  return (
    <>
      <ambientLight intensity={0.44} color="#ffe7c2" />
      <hemisphereLight args={['#ffdca8', '#2a0c0a', 0.56]} />
      <spotLight position={[0.4, 5.2, 0.9]} angle={0.72} penumbra={0.62} intensity={52} color="#ffebb8" />
      <pointLight position={[0.25, 1.5, 1.3]} intensity={5.2} distance={5.5} color="#ffe3a3" />
      <pointLight position={[0, 2.2, -4.6]} intensity={17} distance={12} color="#ffcf7d" />
      <pointLight position={[-4.2, 2.1, -1.2]} intensity={5.0} distance={9} color="#ffb966" />
      <pointLight position={[4.2, 2.1, -1.2]} intensity={5.5} distance={9} color="#ffb966" />

      <SalonRoom3D drama="none" />
      <CardTable3D />
      <DeckShoe3D position={[-0.65, 0, -0.18]} phase="REVEAL" roundNumber={1} playerCount={4} cardBack={cardBack} />
      <FloatingHeroCards />
    </>
  );
}

function FloatingHeroCards() {
  const cardBack = usePrefs((s) => s.cardBack);
  const groupRef = useRef<THREE.Group>(null);
  const backTex = useMemo(() => getCardBackTexture(cardBack), [cardBack]);

  const cardMats = useMemo(() => {
    const edge = new THREE.MeshStandardMaterial({ color: '#f0c862', roughness: 0.32, metalness: 0.45 });
    const back = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.4 });
    return HERO_CARDS.map((card) => {
      const faceTex = getCardFaceTexture(card, true);
      const front = new THREE.MeshStandardMaterial({
        map: faceTex,
        roughness: 0.22,
        metalness: 0.26,
        emissive: new THREE.Color('#c89226'),
        emissiveIntensity: 0.22,
      });
      return [edge, edge, edge, edge, front, back];
    });
  }, [backTex]);

  useEffect(() => {
    return () => {
      const uniq = new Set(cardMats.flat());
      uniq.forEach((m) => m.dispose());
    };
  }, [cardMats]);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.elapsedTime;
    groupRef.current.position.y = 0.64 + Math.sin(t * 0.95) * 0.065;
    groupRef.current.rotation.y = Math.sin(t * 0.42) * 0.24 - 0.16;
  });

  return (
    <group ref={groupRef} position={[0.35, 0.64, 0.08]} rotation={[-0.12, -0.16, 0]}>
      {HERO_CARDS.map((_, i) => (
        <mesh
          key={i}
          position={[(i - 1) * 0.38, -Math.abs(i - 1) * 0.032, i * 0.025]}
          rotation={[0, 0, -(i - 1) * 0.16]}
          material={cardMats[i]}
          scale={1.34}
        >
          <boxGeometry args={[CARD_W, CARD_H, CARD_T]} />
        </mesh>
      ))}
    </group>
  );
}

class HomeBackdropErrorBoundary extends Component<
  { children: ReactNode; onError?: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(): void {
    this.props.onError?.();
  }

  render(): ReactNode {
    if (this.state.hasError) return <Stage motif="fret" />;
    return this.props.children;
  }
}
