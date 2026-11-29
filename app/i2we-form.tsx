import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
} from 'react-native';
import { useState, useMemo } from 'react';
import { router } from 'expo-router';
import { useFormFields, keyboardDismissProps } from '@/hooks/useFormFields';
import { ChevronLeft, Calendar } from 'lucide-react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { colors, spacing } from '@/constants/theme';
import { I2WeService } from '@/services/i2weService';
import MemberPicker, { PickedMember } from '@/components/shared/MemberPicker';
import { sendI2WeMeetingRecordedNotification } from '@/utils/notificationHelpers';
import { useAuth } from '@/contexts/AuthContext';
import DevelopedByFooter from '@/components/shared/DevelopedByFooter';

export default function I2WeForm() {
  const { profile } = useAuth();
  const { field, toolbar } = useFormFields(['notes']);
  const [selectedMember, setSelectedMember] = useState<PickedMember | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [formData, setFormData] = useState({
    meeting_date: '',
    notes: '',
  });

  const maximumMeetingDate = useMemo(() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
  }, []);

  const formatDateForInput = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const maxDateString = useMemo(
    () => formatDateForInput(maximumMeetingDate),
    [maximumMeetingDate]
  );

  const handleDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }

    if (event.type !== 'set' || !selectedDate) {
      return;
    }

    const selectedDateString = formatDateForInput(selectedDate);

    if (selectedDateString > maxDateString) {
      Alert.alert('Pick a valid date', 'Please choose today or a past date for the meeting.');
      return;
    }

    setFormData((previous) => ({
      ...previous,
      meeting_date: selectedDateString,
    }));

    if (Platform.OS === 'ios') {
      setShowDatePicker(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedMember) {
      Alert.alert('Pick a member', 'Please choose a member from your house to meet with.');
      return;
    }

    if (!formData.meeting_date) {
      Alert.alert('Pick a date', 'Please choose a date for the meeting.');
      return;
    }

    if (formData.meeting_date > maxDateString) {
      Alert.alert('Pick a valid date', 'The meeting date must be today or in the past.');
      return;
    }

    try {
      const result = await I2WeService.createMeeting({
        member_2_id: selectedMember.id,
        meeting_date: formData.meeting_date,
        notes: formData.notes,
      });

      // Send notification to the selected member
      if (profile) {
        await sendI2WeMeetingRecordedNotification({
          recipientId: selectedMember.id,
          meetingId: result?.id || '',
          recorderName: profile.full_name || 'A member',
          recorderId: profile.id,
          meetingDate: formData.meeting_date,
          notes: formData.notes,
        });
      }

      // Clear form
      setFormData({
        meeting_date: '',
        notes: '',
      });
      setSelectedMember(null);

      Alert.alert('Meeting recorded', 'Your i2We meeting has been saved. Dhanyavaadalu for logging it.', [
        {
          text: 'OK',
          onPress: () => router.replace('/(tabs)'),
        },
      ]);
    } catch (error) {
      Alert.alert('Could not save', 'We were unable to record your meeting. Please try once more.');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)')} style={styles.backButton}>
          <ChevronLeft size={24} color={colors.text_primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} adjustsFontSizeToFit>
          Log i2We Meeting
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        nestedScrollEnabled
        {...keyboardDismissProps}>
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>i2We - I to WE</Text>
          <Text style={styles.infoDescription}>
            Connect 1-on-1 with fellow house members to build meaningful business relationships
          </Text>
        </View>

        <MemberPicker label="Meet with" value={selectedMember} onChange={setSelectedMember} />

        <Text style={styles.label}>
          Meeting Date <Text style={styles.required}>*</Text>
        </Text>
        {Platform.OS === 'web' ? (
          <View style={styles.dateInputContainer}>
            <Calendar size={20} color={colors.text_secondary} />
            <input
              type="date"
              max={maxDateString}
              value={formData.meeting_date}
              onChange={(event) => {
                setFormData((previous) => ({
                  ...previous,
                  meeting_date: event.target.value,
                }));
              }}
              style={styles.webDateInput as any}
            />
          </View>
        ) : (
          <TouchableOpacity
            style={styles.dateInputContainer}
            onPress={() => setShowDatePicker(true)}
            activeOpacity={0.8}>
            <Calendar size={20} color={colors.text_secondary} />
            <Text style={[styles.dateInput, !formData.meeting_date && styles.datePlaceholder]}>
              {formData.meeting_date || 'Select meeting date'}
            </Text>
          </TouchableOpacity>
        )}

        {Platform.OS !== 'web' && showDatePicker && (
          <DateTimePicker
            value={
              formData.meeting_date
                ? new Date(`${formData.meeting_date}T00:00:00`)
                : maximumMeetingDate
            }
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            maximumDate={maximumMeetingDate}
            onChange={handleDateChange}
          />
        )}
        <Text style={styles.hint}>Only today or past dates are allowed</Text>

        <Text style={styles.label}>Meeting Notes</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          {...field('notes', { multiline: true })}
          placeholder="What did you discuss? Add agenda, notes or next steps..."
          placeholderTextColor={colors.text_tertiary}
          value={formData.notes}
          onChangeText={(text) => setFormData({ ...formData, notes: text })}
          multiline
          maxLength={500}
        />

        <TouchableOpacity style={styles.submitButton} onPress={handleSubmit}>
          <Text style={styles.submitButtonText}>Save meeting</Text>
        </TouchableOpacity>
      <DevelopedByFooter />
      </ScrollView>
      {toolbar}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: 60,
    paddingBottom: spacing.lg,
    backgroundColor: colors.card_background,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: {
    width: 40,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.text_primary,
    flex: 1,
    textAlign: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.xl,
    paddingBottom: 100,
  },
  infoCard: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    borderRadius: 12,
    padding: spacing.lg,
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.3)',
  },
  infoTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.accent_blue,
    marginBottom: spacing.sm,
  },
  infoDescription: {
    fontSize: 14,
    color: colors.text_secondary,
    lineHeight: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text_secondary,
    marginBottom: spacing.sm,
    marginTop: spacing.lg,
  },
  required: {
    color: colors.accent_red,
  },
  input: {
    backgroundColor: colors.card_background,
    borderRadius: 12,
    padding: spacing.md,
    fontSize: 16,
    color: colors.text_primary,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  picker: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card_background,
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  pickerText: {
    fontSize: 16,
    color: colors.text_secondary,
    marginLeft: spacing.md,
  },
  memberList: {
    backgroundColor: colors.card_background,
    borderRadius: 12,
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    maxHeight: 200,
  },
  memberItem: {
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  memberName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text_primary,
    marginBottom: spacing.xs,
  },
  memberDetails: {
    fontSize: 14,
    color: colors.text_tertiary,
  },
  dateInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card_background,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  dateInput: {
    flex: 1,
    padding: spacing.md,
    fontSize: 16,
    color: colors.text_primary,
  },
  datePlaceholder: {
    color: colors.text_tertiary,
  },
  webDateInput: {
    flex: 1,
    marginLeft: spacing.sm,
    backgroundColor: 'transparent',
    borderWidth: 0,
    outlineStyle: 'none' as any,
    color: colors.text_primary,
    fontSize: 16,
    height: 44,
  },
  hint: {
    fontSize: 12,
    color: colors.text_tertiary,
    marginTop: spacing.xs,
  },
  submitButton: {
    backgroundColor: colors.accent_green_bright,
    borderRadius: 12,
    padding: spacing.lg,
    alignItems: 'center',
    marginTop: spacing.xxl,
  },
  submitButtonText: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text_primary,
  },
});
