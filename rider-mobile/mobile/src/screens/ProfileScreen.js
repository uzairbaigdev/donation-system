import React from 'react';
import { Image, Linking, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import appIcon from '../../assets/icon.png';
import Icon from '../components/Icon';
import NotificationBell from '../components/NotificationBell';
import { AppButton, Surface } from '../components/ui';
import { colors, page, radii } from '../theme';

const privacyUrl = (process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || '').trim();

const PROFILE_FIELDS = [
  ['mail-outline', 'Work email', 'email'],
  ['call-outline', 'Phone', 'phone'],
  ['business-outline', 'City', 'city_name'],
  ['navigate-outline', 'Assigned City', 'city_name'],
  ['shield-checkmark-outline', 'Employment status', 'employment_status'],
];

export default function ProfileScreen({ profile, onSignOut, privacyPolicyUrl = privacyUrl, refreshing, onRefresh, onOpenNotifications, unreadCount }) {
  const initial = profile?.full_name?.trim()?.[0]?.toUpperCase() || 'R';
  return (
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} colors={[colors.brand]} />}>
      <View style={styles.heading}><View style={styles.headingCopy}><Text style={styles.title}>My profile</Text><Text style={styles.subtitle}>Your rider account details.</Text></View><NotificationBell count={unreadCount} onPress={onOpenNotifications} /></View>
      <Surface style={styles.profileCard}>
        <View style={styles.identity}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{initial}</Text></View>
          <View style={styles.identityText}><Text style={styles.name}>{profile?.full_name || 'Rider'}</Text><Text style={styles.role}>Authorized rider</Text></View>
        </View>
        <View style={styles.divider} />
        {PROFILE_FIELDS.map(([icon, label, key]) => (
          <View key={key} style={styles.fieldRow}>
            <View style={styles.fieldIcon}><Icon name={icon} size={17} color={colors.muted} /></View>
            <View style={styles.fieldCopy}><Text style={styles.fieldLabel}>{label}</Text><Text style={styles.fieldValue}>{profile?.[key] || 'Not provided'}</Text></View>
          </View>
        ))}
      </Surface>

      <View style={styles.securityNote}><Icon name="lock-closed-outline" size={18} color={colors.success} /><Text style={styles.securityText}>Your sign-in session is protected using secure device storage.</Text></View>
      {privacyPolicyUrl ? <TouchableOpacity accessibilityRole="link" onPress={() => Linking.openURL(privacyPolicyUrl)} style={styles.privacyLink}><Icon name="document-text-outline" size={17} color={colors.brand} /><Text style={styles.privacyText}>Privacy policy</Text><Icon name="open-outline" size={15} color={colors.muted} /></TouchableOpacity> : null}
      <AppButton title="Sign out" icon="log-out-outline" variant="outline" onPress={onSignOut} style={styles.signOut} />
      <View style={styles.branding}><Image source={appIcon} style={styles.brandIcon} alt="" /><Text style={styles.version}>Saylani Rider</Text></View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: page.maxWidth, alignSelf: 'center', paddingHorizontal: page.paddingHorizontal, paddingTop: 21, paddingBottom: 25 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 17 },
  headingCopy: { flex: 1 },
  title: { color: colors.ink, fontSize: 24, fontWeight: '900', letterSpacing: -0.3 },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 4 },
  profileCard: { borderRadius: radii.lg, padding: 18 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  avatar: { width: 56, height: 56, borderRadius: 19, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 25, fontWeight: '900' },
  identityText: { flex: 1 },
  name: { color: colors.ink, fontSize: 18, fontWeight: '900' },
  role: { color: colors.brand, fontSize: 12, fontWeight: '700', marginTop: 4 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 15 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderColor: '#F0F3EF' },
  fieldIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  fieldCopy: { flex: 1 },
  fieldLabel: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  fieldValue: { color: colors.ink, fontSize: 13, fontWeight: '700', marginTop: 3 },
  securityNote: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 13, backgroundColor: colors.successSoft, borderRadius: radii.sm, marginTop: 15 },
  securityText: { flex: 1, color: colors.brandDeep, fontSize: 12, lineHeight: 17 },
  privacyLink: { minHeight: 46, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 9 },
  privacyText: { color: colors.brand, flex: 1, fontSize: 13, fontWeight: '700' },
  signOut: { marginTop: 13 },
  branding: { alignItems: 'center', gap: 6, marginTop: 23 },
  brandIcon: { width: 28, height: 28, borderRadius: 8 },
  version: { color: colors.faint, fontSize: 11 },
});
