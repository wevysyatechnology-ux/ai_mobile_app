import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Line, RadialGradient, Stop } from 'react-native-svg';

const AnimatedG = Animated.createAnimatedComponent(G);

export type SphereStatus = 'idle' | 'listening' | 'thinking' | 'speaking';

interface Props {
  status: SphereStatus;
  size?: number;
}

/**
 * Native SVG wireframe sphere — 16 meridians + 10 parallels (ellipses tilted
 * by X-axis rotation) + a glowing emerald core. Rotates continuously, with
 * speed driven by Savi's status. Rendered entirely with react-native-svg,
 * so no WebView, no CDN, no dev-client rebuild needed.
 */
export default function SaviWireframeSphere({ status, size = 320 }: Props) {
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  const speed =
    status === 'listening' ? 7000
    : status === 'thinking' ? 4000
    : status === 'speaking' ? 5500
    : 11000;

  useEffect(() => {
    spin.stopAnimation();
    pulse.stopAnimation();
    Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: speed, easing: Easing.linear, useNativeDriver: true }),
    ).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: speed / 3, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: speed / 3, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    ).start();
  }, [speed, spin, pulse]);

  const spinDeg = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  // Build static geometry — projected 3D sphere → 2D SVG.
  const { meridians, parallels, dots } = useMemo(() => {
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.42;
    const tilt = -16 * (Math.PI / 180); // slight camera tilt so parallels aren't flat

    // 16 meridians: vertical great circles seen at angles 0..180
    const MERIDIAN_COUNT = 16;
    const mer: Array<{ rx: number; ry: number; rot: number; opacity: number; stroke: string }> = [];
    for (let i = 0; i < MERIDIAN_COUNT; i++) {
      const phi = (i / MERIDIAN_COUNT) * Math.PI; // 0..π
      const rx = r * Math.abs(Math.cos(phi));
      const rot = (phi * 180) / Math.PI;
      const front = Math.sin(phi); // 0 at edge, 1 at center
      mer.push({
        rx: Math.max(0.5, rx),
        ry: r,
        rot,
        opacity: 0.25 + front * 0.55,
        stroke: front > 0.5 ? '#34D399' : '#317559',
      });
    }

    // 10 parallels: horizontal rings at varying latitudes
    const PARALLEL_COUNT = 11;
    const par: Array<{ rx: number; ry: number; cy: number; opacity: number; stroke: string }> = [];
    for (let i = 1; i < PARALLEL_COUNT; i++) {
      const theta = (i / PARALLEL_COUNT) * Math.PI - Math.PI / 2; // -π/2..π/2
      const rLat = r * Math.cos(theta);
      const yLat = r * Math.sin(theta);
      // Apply tilt: ellipse Y-radius = rLat * sin(tilt-ish); here we fake it with small ry
      const ry = Math.max(0.4, rLat * 0.22);
      const opacity = 0.2 + (1 - Math.abs(theta) / (Math.PI / 2)) * 0.5;
      par.push({
        rx: rLat,
        ry,
        cy: cy + yLat * Math.cos(tilt),
        opacity,
        stroke: '#6EE7B7',
      });
    }

    // Vertex dots along equator for sparkle
    const DOTS = 24;
    const d: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < DOTS; i++) {
      const a = (i / DOTS) * Math.PI * 2;
      d.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.22 });
    }

    return { meridians: mer, parallels: par, dots: d };
  }, [size]);

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.42;

  const coreOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.85] });
  const coreScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.08] });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
      {/* Spinning sphere */}
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: spinDeg }] }]}>
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="coreGrad" cx="50%" cy="45%" rx="50%" ry="50%">
              <Stop offset="0%" stopColor="#6EE7B7" stopOpacity="1" />
              <Stop offset="55%" stopColor="#34D399" stopOpacity="0.85" />
              <Stop offset="100%" stopColor="#045C00" stopOpacity="0" />
            </RadialGradient>
            <LinearGradient id="rimGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.9" />
              <Stop offset="100%" stopColor="#045C00" stopOpacity="0.9" />
            </LinearGradient>
          </Defs>

          {/* outer rim */}
          <Circle cx={cx} cy={cy} r={r} stroke="url(#rimGrad)" strokeWidth={1.2} fill="none" />

          {/* meridians */}
          <G origin={`${cx}, ${cy}`}>
            {meridians.map((m, i) => (
              <Ellipse
                key={`mer-${i}`}
                cx={cx}
                cy={cy}
                rx={m.rx}
                ry={m.ry}
                stroke={m.stroke}
                strokeWidth={0.6}
                fill="none"
                opacity={m.opacity}
                rotation={m.rot}
                origin={`${cx}, ${cy}`}
              />
            ))}
          </G>

          {/* parallels */}
          {parallels.map((p, i) => (
            <Ellipse
              key={`par-${i}`}
              cx={cx}
              cy={p.cy}
              rx={p.rx}
              ry={p.ry}
              stroke={p.stroke}
              strokeWidth={0.5}
              fill="none"
              opacity={p.opacity}
            />
          ))}

          {/* dot sparkle on equator */}
          {dots.map((d, i) => (
            <Circle key={`dot-${i}`} cx={d.x} cy={d.y} r={0.9} fill="#6EE7B7" opacity={0.7} />
          ))}
        </Svg>
      </Animated.View>

      {/* Pulsing molten core (doesn't rotate — feels stable like a heart) */}
      <Animated.View
        style={{
          position: 'absolute',
          width: r * 1.1,
          height: r * 1.1,
          borderRadius: r,
          opacity: coreOpacity,
          transform: [{ scale: coreScale }],
        }}
      >
        <Svg width={r * 1.1} height={r * 1.1}>
          <Defs>
            <RadialGradient id="molten" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.7" />
              <Stop offset="25%" stopColor="#6EE7B7" stopOpacity="0.85" />
              <Stop offset="70%" stopColor="#34D399" stopOpacity="0.55" />
              <Stop offset="100%" stopColor="#045C00" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={r * 0.55} cy={r * 0.55} r={r * 0.5} fill="url(#molten)" />
        </Svg>
      </Animated.View>
    </View>
  );
}
