import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform } from 'react-native';
import { router } from 'expo-router';
import { Sparkles, Users, TrendingUp } from 'lucide-react-native';
import { colors, spacing, fontSize, borderRadius } from '@/constants/theme';
import { useAIConsent } from '@/contexts/AIConsentContext';

type ActionKey = 'profile' | 'links' | 'performance';

const ACTIONS: Array<{
  key: ActionKey;
  icon: typeof Sparkles;
  label: string;
  description: string;
}> = [
  {
    key: 'profile',
    icon: Sparkles,
    label: 'Polish my profile',
    description: 'Little touches that help members find you',
  },
  {
    key: 'links',
    icon: Users,
    label: 'Suggest links',
    description: 'Members Savi thinks you should meet',
  },
  {
    key: 'performance',
    icon: TrendingUp,
    label: 'How am I doing?',
    description: 'Your activity, in one honest glance',
  },
];

const SOON_MESSAGES: Record<ActionKey, { title: string; body: string; goLabel: string }> = {
  profile: {
    title: 'Savi is getting ready',
    body: 'Soon Savi will look through your profile and quietly suggest what to add. Till then, open it yourself and keep it fresh — it opens the right doors.',
    goLabel: 'Open my profile',
  },
  links: {
    title: 'Savi is getting ready',
    body: 'Soon Savi will point you to members worth meeting. Till then, have a look through Discover — someone good is always a few taps away.',
    goLabel: 'Browse members',
  },
  performance: {
    title: 'Savi is getting ready',
    body: 'Soon Savi will share how you are showing up here. Till then, your links, deals and meetings are all waiting in Activity.',
    goLabel: 'Open Activity',
  },
};

const GO_ROUTES: Record<ActionKey, string> = {
  profile: '/(tabs)/profile',
  links: '/(tabs)/discover',
  performance: '/(tabs)/activity',
};

export default function AIProfileActions() {
  const { isConsentGranted, consentStatus, requestConsent } = useAIConsent();

  const showSoonMessage = (key: ActionKey) => {
    const { title, body, goLabel } = SOON_MESSAGES[key];
    const go = () => router.push(GO_ROUTES[key] as any);

    if (Platform.OS === 'web') {
      if (window.confirm(`${title}\n\n${body}\n\nTap OK to ${goLabel.toLowerCase()}.`)) {
        go();
      }
      return;
    }
    Alert.alert(title, body, [
      { text: 'Not now', style: 'cancel' },
      { text: goLabel, onPress: go },
    ]);
  };

  const handleActionPress = (key: ActionKey) => {
    if (isConsentGranted) {
      showSoonMessage(key);
      return;
    }
    if (consentStatus === 'declined') {
      const msg = 'AI features are disabled. To enable them, go to Settings and accept the AI consent.';
      Platform.OS === 'web'
        ? window.alert(msg)
        : Alert.alert('AI Features Disabled', msg);
      return;
    }
    requestConsent();
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>A word from Savi</Text>
      {ACTIONS.map((action) => {
        const IconComponent = action.icon;
        return (
          <TouchableOpacity
            key={action.key}
            style={[styles.actionCard, !isConsentGranted && styles.actionCardDisabled]}
            onPress={() => handleActionPress(action.key)}
            activeOpacity={0.7}>
            <View style={styles.iconContainer}>
              <IconComponent size={20} color={colors.accent_green} />
            </View>
            <View style={styles.textContainer}>
              <Text style={styles.label}>{action.label}</Text>
              <Text style={styles.description}>{action.description}</Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.xl,
  },
  title: {
    fontFamily: 'Poppins-Medium',
    fontSize: fontSize.lg,
    color: colors.text_primary,
    marginBottom: spacing.md,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1F1E',
    borderRadius: borderRadius.card,
    padding: spacing.lg,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: '#2A2F2E',
  },
  actionCardDisabled: {
    opacity: 0.5,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent_green + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  textContainer: {
    flex: 1,
  },
  label: {
    fontFamily: 'Poppins-Medium',
    fontSize: fontSize.md,
    color: colors.text_primary,
    marginBottom: spacing.xs,
  },
  description: {
    fontFamily: 'Poppins-Regular',
    fontSize: fontSize.sm,
    color: colors.text_secondary,
  },
});
