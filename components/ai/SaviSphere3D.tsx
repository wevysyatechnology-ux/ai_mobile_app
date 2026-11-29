// Shim before three.js loads.
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
const _proc: any = (globalThis as any).process || ((globalThis as any).process = {});
if (typeof _proc.emitWarning !== 'function') _proc.emitWarning = () => {};
if (typeof _proc.env !== 'object' || _proc.env === null) _proc.env = {};

import { useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { GLView } from 'expo-gl';

const THREE = require('three');

export type SphereStatus = 'idle' | 'listening' | 'thinking' | 'speaking';

interface Props {
  status: SphereStatus;
  size?: number;
}

/**
 * Savi Sphere — direct expo-gl + Three.js (no @react-three/fiber).
 * Renders the EXACT mockup: wireframe icosahedron + particle cloud +
 * glowing inner core, with per-frame noise displacement.
 */
export default function SaviSphere3D({ status, size = 340 }: Props) {
  const statusRef = useRef<SphereStatus>(status);
  statusRef.current = status;

  const onContextCreate = async (gl: any) => {
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.z = 4.2;

    const renderer = new THREE.WebGLRenderer({
      canvas: {
        width,
        height,
        style: {},
        addEventListener: () => {},
        removeEventListener: () => {},
        clientHeight: height,
        clientWidth: width,
        getContext: () => gl,
      } as any,
      context: gl,
      antialias: true,
      alpha: true,
    });
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);

    const group = new THREE.Group();
    scene.add(group);

    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const l1 = new THREE.PointLight(0x34d399, 4.0, 50);
    l1.position.set(4, 4, 4);
    scene.add(l1);
    const l2 = new THREE.PointLight(0x38bdf8, 3.0, 50);
    l2.position.set(-4, -4, 4);
    scene.add(l2);

    const detail = 18;
    const radius = 1.35;
    const baseGeo = new THREE.IcosahedronGeometry(radius, detail);
    const posAttr = baseGeo.attributes.position;
    const count = posAttr.count;

    const orig = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) orig[i] = posAttr.array[i];

    const colors = new Float32Array(count * 3);
    const cForest = new THREE.Color('#045c00');
    const cEuca = new THREE.Color('#317559');
    const cEmer = new THREE.Color('#34d399');
    const cMint = new THREE.Color('#6ee7b7');
    for (let i = 0; i < count; i++) {
      const y = orig[i * 3 + 1] / radius;
      const t = Math.min(1, Math.max(0, (y + 1) * 0.5));
      const vc = new THREE.Color();
      if (t < 0.33) vc.lerpColors(cForest, cEuca, t / 0.33);
      else if (t < 0.66) vc.lerpColors(cEuca, cEmer, (t - 0.33) / 0.33);
      else vc.lerpColors(cEmer, cMint, (t - 0.66) / 0.34);
      colors[i * 3] = vc.r;
      colors[i * 3 + 1] = vc.g;
      colors[i * 3 + 2] = vc.b;
    }
    baseGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const wireMat = new THREE.MeshStandardMaterial({
      wireframe: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      roughness: 0.2,
      metalness: 0.1,
      blending: THREE.AdditiveBlending,
    });
    group.add(new THREE.Mesh(baseGeo, wireMat));

    const pointGeo = new THREE.BufferGeometry();
    pointGeo.setAttribute('position', baseGeo.attributes.position.clone());
    pointGeo.setAttribute('color', new THREE.BufferAttribute(colors.slice(), 3));
    const pointMat = new THREE.PointsMaterial({
      size: 0.065,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    group.add(new THREE.Points(pointGeo, pointMat));

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.7, 24, 24),
      new THREE.MeshBasicMaterial({
        color: 0x045c00,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
      }),
    );
    group.add(core);

    const noise = (x: number, y: number, z: number, t: number) =>
      Math.sin(x * 2.1 + t * 1.8) * Math.cos(y * 2.5 + t * 1.5) * Math.sin(z * 2.2 + t * 1.2) +
      0.5 * Math.sin(x * 4.2 - t * 2.2) * Math.cos(z * 4.0 + t * 2.0);

    const start = Date.now();
    const animate = () => {
      const time = (Date.now() - start) / 1000;
      const st = statusRef.current;
      const amp = st === 'listening' ? 1.3 : st === 'thinking' ? 1.6 : st === 'speaking' ? 1.1 : 0.8;
      const spin = st === 'listening' ? 0.011 : st === 'thinking' ? 0.018 : st === 'speaking' ? 0.013 : 0.007;

      group.rotation.y += spin;
      group.rotation.z = Math.sin(time * 0.8) * 0.12;

      const posArr = baseGeo.attributes.position.array as Float32Array;
      const partArr = pointGeo.attributes.position.array as Float32Array;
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
      baseGeo.attributes.position.needsUpdate = true;
      baseGeo.computeVertexNormals();
      pointGeo.attributes.position.needsUpdate = true;

      const s = 1.0 + 0.08 * Math.sin(time * 2.4);
      core.scale.set(s, s, s);

      renderer.render(scene, camera);
      gl.endFrameEXP();
      requestAnimationFrame(animate);
    };
    animate();
  };

  return (
    <View style={[styles.wrap, { width: size, height: size }]} pointerEvents="none">
      <GLView
        style={{ width: size, height: size }}
        onContextCreate={onContextCreate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
