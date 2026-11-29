import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform } from 'react-native';
import { router } from 'expo-router';
import { Sparkles, Users, TrendingUp } from 'lucide-react-native';
import { colors, spacing, fontSize, borderRadius } from '@/constants/theme';
import { useAIConsent } from '@/contexts/AIConsentContext';

type ActionKey = 'profile' | 'connections' | 'performance';

const ACTIONS: Array<{
  key: ActionKey;
  icon: typeof Sparkles;
  label: string;
  description: string;
}> = [
  {
    key: 'profile',
    icon: Sparkles,
    label: 'Improve my profile',
    description: 'AI suggestions to enhance visibility',
  },
  {
    key: 'connections',
    icon: Users,
    label: 'Suggest connections',
    description: 'Find members you should meet',
  },
  {
    key: 'performance',
    icon: TrendingUp,
    label: 'How am I performing?',
    description: 'Get insights on your engagement',
  },
];

const SOON_MESSAGES: Record<ActionKey, { title: string; body: string; goLabel: string }> = {
  profile: {
    title: 'Coming soon with Savi',
    body: 'Savi, your AI assistant, will review your profile and suggest improvements. Until then, open your profile to keep it fresh.',
    goLabel: 'Open my profile',
  },
  connections: {
    title: 'Coming soon with Savi',
    body: 'Savi will soon suggest members you should meet. For now, explore members in Discover.',
    goLabel: 'Browse members',
  },
  performance: {
    title: 'Coming soon with Savi',
    body: 'Savi will share insights on your engagement. For now, see your links, deals and meetings in Activity.',
    goLabel: 'Open Activity',
  },
};

const GO_ROUTES: Record<ActionKey, string> = {
  profile: '/(tabs)/profile',
  connections: '/(tabs)/discover',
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
      <Text style={styles.title}>AI Insights</Text>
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
