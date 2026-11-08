'use client';
import { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Float, Stars, Sparkles } from '@react-three/drei';
import * as THREE from 'three';

// Adaptive 3D quality: detect GPU/mobile, degrade gracefully.
export function useAdaptiveQuality() {
  const [tier, setTier] = useState<'high' | 'low'>('high');
  useEffect(() => {
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
    const cores = navigator.hardwareConcurrency ?? 4;
    const mobile = /Mobi|Android/i.test(navigator.userAgent);
    if (mobile && (mem <= 4 || cores <= 4)) setTier('low');
  }, []);
  return tier;
}

function CameraRig({ progress }: { progress: number }) {
  const { camera } = useThree();
  useFrame(() => {
    // Cinematic camera tied to scroll: dolly + orbit, not just fade-ins.
    const t = progress;
    const radius = 8 - t * 3;
    const angle = t * Math.PI * 1.2;
    const target = new THREE.Vector3(
      Math.sin(angle) * radius,
      1.5 + t * 2.5,
      Math.cos(angle) * radius
    );
    camera.position.lerp(target, 0.06);
    camera.lookAt(0, 1.2 + t * 1.5, 0);
  });
  return null;
}

function MandapScene({ tier }: { tier: 'high' | 'low' }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => {
    if (ref.current) ref.current.rotation.y = s.clock.elapsedTime * 0.1;
  });
  const count: [number, number, number][] = tier === 'high'
    ? [[0, 0, 0], [2, 0, 1], [-2, 0, 1], [1, 0, -2], [-1, 0, -2]]
    : [[0, 0, 0]];
  return (
    <group ref={ref}>
      {count.map((p, i) => (
        <Float key={i} speed={2} rotationIntensity={0.4} floatIntensity={0.8}>
          <mesh position={p as unknown as [number, number, number]}>
            <torusGeometry args={[0.9, 0.08, tier === 'low' ? 8 : 16, tier === 'low' ? 24 : 64]} />
            <meshStandardMaterial color={i === 0 ? '#D4AF37' : '#5C0A0A'} metalness={0.7} roughness={0.25} />
          </mesh>
        </Float>
      ))}
      {/* Diya flames */}
      {tier === 'high' ? <Sparkles count={120} scale={8} size={3} speed={0.4} color="#FFD977" /> : <Stars radius={40} depth={10} count={800} factor={2} fade />}
    </group>
  );
}

// Scroll-driven experience: parent passes 0..1 scroll progress.
export function HinduWeddingExperience({ progress }: { progress: number }) {
  const tier = useAdaptiveQuality();
  return (
    <Canvas
      dpr={tier === 'low' ? [1, 1.25] : [1, 2]}
      gl={{ antialias: tier === 'high', powerPreference: 'high-performance' }}
      camera={{ position: [0, 1.5, 8], fov: 45 }}
    >
      <ambientLight intensity={0.7} />
      <pointLight position={[4, 6, 4]} intensity={1.2} color="#FFD977" />
      <pointLight position={[-4, 3, -2]} intensity={0.6} color="#FF6B6B" />
      <MandapScene tier={tier} />
      <CameraRig progress={progress} />
    </Canvas>
  );
}
