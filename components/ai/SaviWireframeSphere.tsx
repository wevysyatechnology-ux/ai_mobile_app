import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, RadialGradient, Stop } from 'react-native-svg';

export type SphereStatus = 'idle' | 'listening' | 'thinking' | 'speaking';

interface Props {
  status: SphereStatus;
  size?: number;
  /** Number of points on the sphere. 700 is a good balance for mid-range Android. */
  density?: number;
}

/**
 * Savi Particle Sphere — native SVG point cloud, matches the Stitch mockup.
 * Uses a Fibonacci lattice to place `density` points evenly on a unit sphere,
 * applies a per-vertex noise bump for an organic blob shape, projects with
 * perspective, and rotates continuously. Spin speed and amplitude vary with
 * Savi's conversation status.
 */
export default function SaviWireframeSphere({ status, size = 340, density = 700 }: Props) {
  const spin = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;

  const speed =
    status === 'listening' ? 9000
    : status === 'thinking' ? 4500
    : status === 'speaking' ? 6500
    : 14000;

  useEffect(() => {
    spin.stopAnimation();
    breathe.stopAnimation();
    Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: speed, easing: Easing.linear, useNativeDriver: true }),
    ).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: speed / 3, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration: speed / 3, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    ).start();
  }, [speed, spin, breathe]);

  // Generate 3D points once, evenly spaced on a unit sphere, with a per-point
  // noise bump so the silhouette reads "organic blob" not "perfect ball".
  const points = useMemo(() => {
    const pts: Array<{ x: number; y: number; z: number }> = [];
    const PHI = Math.PI * (Math.sqrt(5) - 1); // golden angle
    for (let i = 0; i < density; i++) {
      const y = 1 - (i / (density - 1)) * 2; // -1 … 1
      const radius = Math.sqrt(1 - y * y);
      const theta = PHI * i;
      let x = Math.cos(theta) * radius;
      let z = Math.sin(theta) * radius;

      // Blob noise: low-freq sin/cos lumps along the surface
      const bump =
        0.08 * Math.sin(3.1 * x + 1.2 * y) +
        0.06 * Math.cos(2.4 * z + 0.9 * x) +
        0.05 * Math.sin(1.7 * y + 2.6 * z);
      const r = 1 + bump;
      pts.push({ x: x * r, y: y * r, z: z * r });
    }
    return pts;
  }, [density]);

  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.42;

  const spinDeg = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const breatheOpacity = breathe.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.95] });
  const breatheScale = breathe.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.03] });

  // Pre-sort points by Z once (we spin in CSS so Z order stays approximately correct
  // for the central viewing angle). Back-to-front for painter's algorithm feel.
  const sorted = useMemo(() => [...points].sort((a, b) => a.z - b.z), [points]);

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ rotate: spinDeg }, { scale: breatheScale }],
        opacity: breatheOpacity,
      }}
      pointerEvents="none"
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.35" />
            <Stop offset="60%" stopColor="#34D399" stopOpacity="0.12" />
            <Stop offset="100%" stopColor="#045C00" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        {/* Soft outer glow */}
        <Circle cx={cx} cy={cy} r={R * 1.25} fill="url(#glow)" />

        {/* Particle cloud */}
        <G>
          {sorted.map((p, i) => {
            const zNorm = (p.z + 1.1) / 2.2; // 0 (back) … 1 (front)
            const pointSize = 0.6 + zNorm * 1.6;
            const px = cx + p.x * R;
            const py = cy - p.y * R;
            // Front points: bright mint. Back: deep forest. Rim gets a subtle
            // sideways highlight for depth.
            const alpha = 0.25 + zNorm * 0.7;
            const color =
              zNorm > 0.75 ? '#CFFAE5'
              : zNorm > 0.55 ? '#6EE7B7'
              : zNorm > 0.35 ? '#34D399'
              : zNorm > 0.2 ? '#317559'
              : '#045C00';
            return (
              <Circle
                key={i}
                cx={px}
                cy={py}
                r={pointSize}
                fill={color}
                opacity={alpha}
              />
            );
          })}
        </G>
      </Svg>
    </Animated.View>
  );
}
