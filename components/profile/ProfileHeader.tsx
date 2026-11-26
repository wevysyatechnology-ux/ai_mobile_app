import { View, Text, StyleSheet, Image } from 'react-native';
import { User as UserIcon, Home } from 'lucide-react-native';
import { colors, spacing, fontSize, borderRadius } from '@/constants/theme';
import type { User } from '@/types';
import ProfilePictureUploader from './ProfilePictureUploader';

const PRIVILEGED_BADGE = require('@/assets/images/badges/privileged-member.png');

interface ProfileHeaderProps {
  user: User;
  /** When provided the avatar becomes tappable for upload */
  onPhotoUpdated?: (url: string) => void;
}

export default function ProfileHeader({ user, onPhotoUpdated }: ProfileHeaderProps) {
  const getBadgeColor = () => {
    if (user.tier === 'privileged') return '#FFD700';
    if (user.tier === 'regular') return colors.accent_green;
    return colors.text_secondary;
  };

  const getTierLabel = () => {
    return user.tier.charAt(0).toUpperCase() + user.tier.slice(1);
  };

  return (
    <View style={styles.container}>
      <View style={styles.avatarContainer}>
        {onPhotoUpdated && user.id ? (
          <ProfilePictureUploader
            userId={user.id}
            currentPhotoUrl={user.profile_photo}
            size={100}
            onUploadSuccess={onPhotoUpdated}
          />
        ) : user.profile_photo ? (
          <Image source={{ uri: user.profile_photo }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <UserIcon size={48} color={colors.text_secondary} />
          </View>
        )}
        {!onPhotoUpdated && user.is_online && <View style={styles.onlineIndicator} />}
      </View>

      <View style={styles.nameRow}>
        <Text style={styles.name}>{user.name}</Text>
        {user.tier === 'privileged' && (
          <Image source={PRIVILEGED_BADGE} style={styles.nameBadgeIcon} />
        )}
      </View>
      <Text style={styles.category}>{user.category}</Text>
      {user.house_name ? (
        <View style={styles.houseRow}>
          <Home size={14} color={colors.text_secondary} />
          <Text style={styles.houseText}>House: {user.house_name}</Text>
        </View>
      ) : null}
      <Text style={styles.location}>{user.location}</Text>

      <View style={[styles.badge, { backgroundColor: getBadgeColor() + '20' }]}>
        <Text style={[styles.badgeText, { color: getBadgeColor() }]}>
          {getTierLabel()} Member
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: spacing.md,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.bg_card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.2)',
  },
  onlineIndicator: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.accent_green_bright,
    borderWidth: 3,
    borderColor: colors.bg_primary,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: spacing.xs,
  },
  name: {
    fontFamily: 'Poppins-Bold',
    fontSize: fontSize.xxl,
    color: colors.text_primary,
    flexShrink: 1,
  },
  nameBadgeIcon: {
    width: 22,
    height: 22,
    resizeMode: 'contain',
  },
  category: {
    fontFamily: 'Poppins-Medium',
    fontSize: fontSize.md,
    color: colors.accent_green_bright,
    marginBottom: spacing.xs,
  },
  houseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  houseText: {
    fontFamily: 'Poppins-Medium',
    fontSize: fontSize.sm,
    color: colors.text_primary,
  },
  location: {
    fontFamily: 'Poppins-Regular',
    fontSize: fontSize.sm,
    color: colors.text_secondary,
    marginBottom: spacing.md,
  },
  badge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.button,
  },
  badgeText: {
    fontFamily: 'Poppins-Medium',
    fontSize: fontSize.sm,
  },
});
