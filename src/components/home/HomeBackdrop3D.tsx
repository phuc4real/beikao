import { Component, useMemo, useRef, type ReactNode } from 'react';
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
 * Slow orbiting camera frames the table on the right while a dark vignette
 * keeps the left editorial menu razor-sharp and readable.
 */
export function HomeBackdrop3D({ onWebGLFallback }: { onWebGLFallback?: () => void }) {
  return (
    <HomeBackdropErrorBoundary onError={onWebGLFallback}>
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
        <Canvas
          dpr={[1, 1.75]}
          camera={{ position: [1.6, 2.05, 4.4], fov: 42, near: 0.1, far: 40 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <color attach="background" args={['#140506']} />
          <fog attach="fog" args={['#1c0809', 7.5, 19]} />
          <HomeSceneContent />
        </Canvas>
        {/* Soft left-side lacquer vignette so the vertical menu always pops */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(95deg, rgba(16,4,5,0.92) 0%, rgba(16,4,5,0.78) 38%, rgba(16,4,5,0.22) 72%, rgba(16,4,5,0.42) 100%)',
          }}
        />
      </div>
    </HomeBackdropErrorBoundary>
  );
}

function HomeSceneContent() {
  const cardBack = usePrefs((s) => s.cardBack);
  const camTarget = useMemo(() => new THREE.Vector3(-0.75, 0.36, -0.35), []);

  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime;
    camera.position.set(
      1.35 + Math.sin(t * 0.14) * 0.68,
      2.02 + Math.sin(t * 0.11) * 0.12,
      4.35 + Math.cos(t * 0.14) * 0.28,
    );
    camera.lookAt(camTarget);
  });

  return (
    <>
      <ambientLight intensity={0.46} color="#ffe7c2" />
      <hemisphereLight args={['#ffdca8', '#2a0c0a', 0.55]} />
      <spotLight position={[0.2, 5.2, 0.9]} angle={0.78} penumbra={0.65} intensity={46} color="#ffebb8" />
      <pointLight position={[0, 2.2, -4.6]} intensity={16} distance={12} color="#ffcf7d" />
      <pointLight position={[-4.2, 2.1, -1.2]} intensity={5.5} distance={9} color="#ffb966" />
      <pointLight position={[4.2, 2.1, -1.2]} intensity={5.5} distance={9} color="#ffb966" />

      <SalonRoom3D drama="none" />
      <CardTable3D />
      <DeckShoe3D position={[-0.4, 0, -0.25]} phase="REVEAL" roundNumber={1} playerCount={4} cardBack={cardBack} />
      <FloatingHeroCards />
    </>
  );
}

function FloatingHeroCards() {
  const cardBack = usePrefs((s) => s.cardBack);
  const groupRef = useRef<THREE.Group>(null);
  const backTex = useMemo(() => getCardBackTexture(cardBack), [cardBack]);

  const cardMats = useMemo(() => {
    const edge = new THREE.MeshStandardMaterial({ color: '#f0c862', roughness: 0.35, metalness: 0.4 });
    const back = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.4 });
    return HERO_CARDS.map((card) => {
      const faceTex = getCardFaceTexture(card, true);
      const front = new THREE.MeshStandardMaterial({
        map: faceTex,
        roughness: 0.24,
        metalness: 0.28,
        emissive: new THREE.Color('#c89226'),
        emissiveIntensity: 0.2,
      });
      return [edge, edge, edge, edge, front, back];
    });
  }, [backTex]);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.elapsedTime;
    groupRef.current.position.y = 0.68 + Math.sin(t * 0.95) * 0.08;
    groupRef.current.rotation.y = Math.sin(t * 0.45) * 0.28 - 0.12;
  });

  return (
    <group ref={groupRef} position={[0.42, 0.68, 0.05]} rotation={[-0.14, -0.12, 0]}>
      {HERO_CARDS.map((_, i) => (
        <mesh
          key={i}
          position={[(i - 1) * 0.36, -Math.abs(i - 1) * 0.03, i * 0.025]}
          rotation={[0, 0, -(i - 1) * 0.18]}
          material={cardMats[i]}
          scale={1.3}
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
