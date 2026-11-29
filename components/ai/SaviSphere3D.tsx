import { useMemo, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { Canvas, useFrame } from '@react-three/fiber/native';
import * as THREE from 'three';

export type SphereStatus = 'idle' | 'listening' | 'thinking' | 'speaking';

interface Props {
  status: SphereStatus;
  size?: number;
}

/**
 * Savi Sphere 3D — native Three.js via @react-three/fiber on expo-gl.
 * Direct port of Anil's mockup: icosahedron (detail 28), vertex colors
 * from deep-forest → mint along Y, organic noise displacement animated
 * every frame, additive wireframe + point cloud + glowing inner core.
 * Spin/displacement amplitude varies with Savi's status.
 */
function OrganicSphere({ status }: { status: SphereStatus }) {
  const group = useRef<THREE.Group>(null);
  const wireRef = useRef<THREE.Mesh>(null);
  const pointsRef = useRef<THREE.Points>(null);
  const coreRef = useRef<THREE.Mesh>(null);

  // Build geometry once. r128/three stores positions in a Float32Array; we
  // keep a copy of the initial positions so we can displace them each frame
  // without re-generating the mesh.
  const { baseGeom, pointGeom, orig, count } = useMemo(() => {
    const detail = 20; // r125 mockup uses 28; dial down for mobile GPUs
    const radius = 1.35;
    const geo = new THREE.IcosahedronGeometry(radius, detail);
    const posAttr = geo.attributes.position;
    const n = posAttr.count;

    const o = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) o[i] = posAttr.array[i];

    const colors = new Float32Array(n * 3);
    const cForest = new THREE.Color('#045c00');
    const cEuca = new THREE.Color('#317559');
    const cEmer = new THREE.Color('#34d399');
    const cMint = new THREE.Color('#6ee7b7');
    for (let i = 0; i < n; i++) {
      const y = o[i * 3 + 1] / radius;
      const t = Math.min(1, Math.max(0, (y + 1) * 0.5));
      const vc = new THREE.Color();
      if (t < 0.33) vc.lerpColors(cForest, cEuca, t / 0.33);
      else if (t < 0.66) vc.lerpColors(cEuca, cEmer, (t - 0.33) / 0.33);
      else vc.lerpColors(cEmer, cMint, (t - 0.66) / 0.34);
      colors[i * 3] = vc.r;
      colors[i * 3 + 1] = vc.g;
      colors[i * 3 + 2] = vc.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', geo.attributes.position.clone());
    pg.setAttribute('color', new THREE.BufferAttribute(colors.slice(), 3));

    return { baseGeom: geo, pointGeom: pg, orig: o, count: n };
  }, []);

  const noise = (x: number, y: number, z: number, t: number) =>
    Math.sin(x * 2.1 + t * 1.8) * Math.cos(y * 2.5 + t * 1.5) * Math.sin(z * 2.2 + t * 1.2) +
    0.5 * Math.sin(x * 4.2 - t * 2.2) * Math.cos(z * 4.0 + t * 2.0);

  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();
    const amp =
      status === 'listening' ? 1.3
      : status === 'thinking' ? 1.6
      : status === 'speaking' ? 1.1
      : 0.8;
    const spin =
      status === 'listening' ? 0.011
      : status === 'thinking' ? 0.018
      : status === 'speaking' ? 0.013
      : 0.007;

    if (group.current) {
      group.current.rotation.y += spin;
      group.current.rotation.z = Math.sin(time * 0.8) * 0.12;
    }

    const posArr = baseGeom.attributes.position.array as Float32Array;
    const partArr = pointGeom.attributes.position.array as Float32Array;

    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      const ox = orig[idx], oy = orig[idx + 1], oz = orig[idx + 2];
      const len = Math.sqrt(ox * ox + oy * oy + oz * oz);
      const nx = ox / len, ny = oy / len, nz = oz / len;

      const w1 = noise(nx * 1.5, ny * 1.5, nz * 1.5, time * 1.4);
      const w2 = Math.sin(ny * 4.0 + time * 3.0) * 0.12;
      const w3 = Math.cos(nx * 3.5 - time * 2.5) * 0.08;
      const d = (w1 * 0.28 + w2 + w3) * (0.8 + 0.2 * Math.sin(time * 0.5)) * amp;

      const cx = ox + nx * d, cy = oy + ny * d, cz = oz + nz * d;
      posArr[idx] = cx; posArr[idx + 1] = cy; posArr[idx + 2] = cz;
      partArr[idx] = cx; partArr[idx + 1] = cy; partArr[idx + 2] = cz;
    }
    baseGeom.attributes.position.needsUpdate = true;
    baseGeom.computeVertexNormals();
    pointGeom.attributes.position.needsUpdate = true;

    if (coreRef.current) {
      const s = 1.0 + 0.08 * Math.sin(time * 2.4);
      coreRef.current.scale.set(s, s, s);
    }
  });

  return (
    <group ref={group}>
      <ambientLight intensity={0.65} />
      <pointLight position={[4, 4, 4]} color={0x34d399} intensity={4.0} distance={50} />
      <pointLight position={[-4, -4, 4]} color={0x38bdf8} intensity={3.0} distance={50} />

      {/* wireframe mesh */}
      <mesh ref={wireRef} geometry={baseGeom}>
        <meshStandardMaterial
          wireframe
          vertexColors
          transparent
          opacity={0.9}
          roughness={0.2}
          metalness={0.1}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* point cloud */}
      <points ref={pointsRef} geometry={pointGeom}>
        <pointsMaterial
          size={0.065}
          vertexColors
          transparent
          opacity={0.92}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
        />
      </points>

      {/* glowing core */}
      <mesh ref={coreRef}>
        <sphereGeometry args={[1.35 * 0.7, 24, 24]} />
        <meshBasicMaterial
          color={0x045c00}
          transparent
          opacity={0.38}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

export default function SaviSphere3D({ status, size = 340 }: Props) {
  return (
    <View style={[styles.wrap, { width: size, height: size }]} pointerEvents="none">
      <Canvas
        camera={{ position: [0, 0, 4.2], fov: 45 }}
        gl={{ antialias: true, alpha: true }}
        style={{ backgroundColor: 'transparent' }}
      >
        <OrganicSphere status={status} />
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
