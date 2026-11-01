// The 3D aircraft in a studio: lit by in-scene light panels (no HDR download), contact shadow,
// slow turntable, drag to orbit. Rendering stops while the card is offscreen.
import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { AircraftType } from '@shared/aircraft';
import type { Livery } from '@shared/liveries';
import { AircraftModel, SIZE, type Attitude } from './AircraftModel';
import { useReducedMotion } from '../hooks/ui';

interface Props {
  type: AircraftType;
  livery: Livery;
  airlineName?: string;
  registration?: string;
  attitude?: Attitude;
  gearDown?: boolean;
  dark: boolean;
}

export function AircraftViewer({ type, livery, airlineName, registration, attitude, gearDown, dark }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const reduced = useReducedMotion();
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.05 });
    if (host.current) io.observe(host.current);
    return () => io.disconnect();
  }, []);

  // Wider bodies need the camera further back to keep the whole span in frame.
  const aspect = type.spanM / type.lengthM;
  const dist = SIZE * (1.6 + 0.35 * Math.max(0, aspect - 0.8));

  return (
    <div ref={host} className="ft-viewer" role="img" aria-label={`3D model of a ${type.name}${registration ? `, registration ${registration}` : ''}. Drag to rotate.`}>
      <Canvas
        shadows
        dpr={[1, 2]}
        frameloop={visible ? 'always' : 'never'}
        camera={{ position: [dist * 0.62, dist * 0.2, dist * 0.78], fov: 34, near: 0.1, far: 200 }}
        gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: dark ? 0.95 : 1.0 }}
        onDoubleClick={() => controls.current?.reset()}
      >
        <ambientLight intensity={dark ? 0.25 : 0.4} />
        <directionalLight position={[6, 10, 4]} intensity={dark ? 1.6 : 2.2} castShadow shadow-mapSize={[1024, 1024]} />
        <Suspense fallback={null}>
          <Environment resolution={256} frames={1}>
            <Lightformer form="rect" intensity={2.4} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[14, 6, 1]} />
            <Lightformer form="rect" intensity={1.2} position={[-8, 2, 2]} rotation-y={Math.PI / 2} scale={[10, 3, 1]} color="#dbe8ff" />
            <Lightformer form="rect" intensity={1.0} position={[8, 1, -3]} rotation-y={-Math.PI / 2} scale={[10, 2, 1]} color="#fff1e0" />
            <Lightformer form="ring" intensity={0.8} position={[0, 2, -9]} scale={5} />
          </Environment>
          <AircraftModel type={type} livery={livery} airlineName={airlineName} registration={registration} attitude={attitude} gearDown={gearDown} animate={!reduced} />
        </Suspense>
        <ContactShadows position={[0, -1.25, 0]} opacity={dark ? 0.55 : 0.35} scale={SIZE * 2.2} blur={2.6} far={4} resolution={512} frames={reduced ? 1 : Infinity} />
        <OrbitControls
          ref={controls}
          enablePan={false}
          minDistance={dist * 0.55}
          maxDistance={dist * 1.6}
          minPolarAngle={0.25}
          maxPolarAngle={Math.PI / 2 + 0.05}
          autoRotate={!reduced}
          autoRotateSpeed={0.55}
          enableDamping
        />
      </Canvas>
    </div>
  );
}
