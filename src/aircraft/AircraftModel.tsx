// The aircraft for a type: a real GLB from public/models when one has been added (the type's own, or
// the generic one for its class), otherwise the procedural model in the airline's colours. Either way it is normalised to SIZE units long, nose +x.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { glbCandidates, type AircraftType, type GlbModel } from '@shared/aircraft';
import type { Livery } from '@shared/liveries';
import { animateRig, buildAircraft } from './procedural';

export const SIZE = 8;

export interface Attitude {
  pitchDeg: number;
  bankDeg: number;
}

interface Props {
  type: AircraftType;
  livery: Livery;
  airlineName?: string;
  registration?: string;
  gearDown?: boolean;
  attitude?: Attitude;
  animate?: boolean;
}

const glbChecks = new Map<string, Promise<boolean>>();

/** Whether public/models/<file> exists. Vite answers unknown paths with index.html, so check the type. */
function glbExists(file: string): Promise<boolean> {
  if (!glbChecks.has(file)) {
    glbChecks.set(
      file,
      fetch(`/models/${file}`, { method: 'HEAD' })
        .then((r) => r.ok && !(r.headers.get('content-type') ?? '').includes('text/html'))
        .catch(() => false),
    );
  }
  return glbChecks.get(file)!;
}

/** The first model file present for the type (its own, then the generic one for its class), or null. */
export function useGlb(type: AircraftType): GlbModel | null {
  const [glb, setGlb] = useState<GlbModel | null>(null);
  useEffect(() => {
    let live = true;
    setGlb(null);
    (async () => {
      for (const c of glbCandidates(type)) {
        if (await glbExists(c.file)) return live && setGlb(c);
      }
    })();
    return () => {
      live = false;
    };
  }, [type]);
  return glb;
}

function Procedural({ type, livery, airlineName, registration, gearDown, animate = true }: Props) {
  const rig = useMemo(
    () => buildAircraft(type, { livery, airlineName, registration, gearDown }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [type.code, livery, airlineName, registration],
  );
  useEffect(() => () => rig.dispose(), [rig]);
  useEffect(() => {
    rig.gear.visible = !!gearDown;
  }, [rig, gearDown]);
  useFrame((state, dt) => animate && animateRig(rig, state.clock.elapsedTime, Math.min(dt, 0.05)));
  return <primitive object={rig.group} scale={SIZE / rig.lengthM} />;
}

function Glb({ glb }: { glb: GlbModel }) {
  const { scene } = useGLTF(`/models/${glb.file}`);
  const object = useMemo(() => {
    const root = scene.clone(true);
    root.rotation.y = glb.rotationY ?? 0;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    // Nose is +x after the turn, so x is the length (as for the procedural model).
    const scale = (glb.scale ?? 1) * (SIZE / size.x);
    const centre = box.getCenter(new THREE.Vector3());
    const wrap = new THREE.Group();
    root.position.sub(centre);
    wrap.add(root);
    wrap.scale.setScalar(scale);
    wrap.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    return wrap;
  }, [scene, glb]);
  return <primitive object={object} />;
}

export function AircraftModel(props: Props) {
  const glb = useGlb(props.type);
  const ref = useRef<THREE.Group>(null);
  const att = useRef({ pitch: 0, bank: 0 });

  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = 1 - Math.exp(-dt * 2.5);
    att.current.pitch += ((props.attitude?.pitchDeg ?? 0) - att.current.pitch) * k;
    att.current.bank += ((props.attitude?.bankDeg ?? 0) - att.current.bank) * k;
    g.rotation.order = 'YZX';
    g.rotation.z = THREE.MathUtils.degToRad(att.current.pitch);
    g.rotation.x = THREE.MathUtils.degToRad(att.current.bank);
  });

  return (
    <group ref={ref}>
      {glb ? (
        <Suspense fallback={<Procedural {...props} />}>
          <Glb glb={glb} />
        </Suspense>
      ) : (
        <Procedural {...props} />
      )}
    </group>
  );
}
