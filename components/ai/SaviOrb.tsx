import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import { colors } from '@/constants/theme';

export type OrbStatus = 'idle' | 'listening' | 'thinking' | 'speaking';

interface Props {
  status: OrbStatus;
  size?: number;
}

/**
 * Savi Orb — native-only replacement for the Three.js sphere. Three concentric
 * emerald rings pulse and rotate at speeds tied to Savi's status: slow and
 * steady when idle, lively when listening, racing when thinking, warm swell
 * when speaking. No WebView, no CDN, no dev-client rebuild needed.
 */
export default function SaviOrb({ status, size = 300 }: Props) {
  const spin = useSharedValue(0);
  const pulse = useSharedValue(0);
  const shimmer = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(spin);
    cancelAnimation(pulse);
    cancelAnimation(shimmer);

    const speed =
      status === 'listening' ? 2000
      : status === 'thinking' ? 1100
      : status === 'speaking' ? 1600
      : 4000;

    spin.value = withRepeat(
      withTiming(1, { duration: speed * 3, easing: Easing.linear }),
      -1,
      false,
    );
    pulse.value = withRepeat(
      withTiming(1, { duration: speed, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
    shimmer.value = withRepeat(
      withTiming(1, { duration: speed * 1.4, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [status, spin, pulse, shimmer]);

  const ringAStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${spin.value * 360}deg` },
      { scale: 1 + pulse.value * 0.06 },
    ],
    opacity: 0.55 + pulse.value * 0.35,
  }));

  const ringBStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${-spin.value * 240}deg` },
      { scale: 1 - pulse.value * 0.04 },
    ],
    opacity: 0.45 + shimmer.value * 0.4,
  }));

  const ringCStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${spin.value * 180}deg` },
      { scale: 1 + shimmer.value * 0.08 },
    ],
    opacity: 0.35 + pulse.value * 0.5,
  }));

  const coreStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.12 }],
    opacity: 0.6 + pulse.value * 0.35,
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.25 + pulse.value * 0.45,
    transform: [{ scale: 1 + pulse.value * 0.18 }],
  }));

  const inner = size * 0.42;
  const mid = size * 0.72;
  const outer = size * 0.98;

  return (
    <View style={[styles.wrap, { width: size, height: size }]} pointerEvents="none">
      {/* ambient glow */}
      <Animated.View style={[styles.glow, { width: size, height: size }, glowStyle]}>
        <LinearGradient
          colors={['rgba(52,211,153,0.30)', 'rgba(4,92,0,0.18)', 'transparent']}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* outer ring */}
      <Animated.View
        style={[
          styles.ring,
          { width: outer, height: outer, borderRadius: outer / 2, borderColor: colors.accent },
          ringAStyle,
        ]}
      />
      {/* mid ring */}
      <Animated.View
        style={[
          styles.ring,
          {
            width: mid,
            height: mid,
            borderRadius: mid / 2,
            borderColor: colors.accent_green_bright,
            borderWidth: 1.5,
          },
          ringBStyle,
        ]}
      />
      {/* inner ring */}
      <Animated.View
        style={[
          styles.ring,
          {
            width: outer * 0.85,
            height: outer * 0.85,
            borderRadius: outer / 2,
            borderColor: colors.accent_green_glow,
            borderWidth: 0.75,
            borderStyle: 'dashed',
          },
          ringCStyle,
        ]}
      />

      {/* molten core */}
      <Animated.View style={[styles.core, { width: inner, height: inner, borderRadius: inner / 2 }, coreStyle]}>
        <LinearGradient
          colors={[colors.accent_green_glow, colors.accent_green_bright, colors.accent_green]}
          style={StyleSheet.absoluteFill}
          start={{ x: 0.2, y: 0.1 }}
          end={{ x: 0.9, y: 1 }}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    borderRadius: 999,
    overflow: 'hidden',
  },
  ring: {
    position: 'absolute',
    borderWidth: 1,
  },
  core: {
    position: 'absolute',
    overflow: 'hidden',
    shadowColor: colors.accent_green_bright,
    shadowOpacity: 0.9,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 0 },
  },
});
