import React, { useState } from 'react';
import { Image, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import saylaniLogo from '../../assets/saylani-logo.png';
import { AppButton, Surface, TextField } from '../components/ui';
import Icon from '../components/Icon';
import { colors, page, radii } from '../theme';

const privacyUrl = (process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || '').trim();

export default function LoginScreen({ onSignIn, privacyPolicyUrl = privacyUrl, initialError = '' }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);

  const submit = async () => {
    if (!email.trim() || !password) {
      setError('Enter your work email and password to continue.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await onSignIn(email.trim(), password);
    } catch (signInError) {
      setError(signInError.message || 'Sign in failed. Check your details and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          <View style={styles.brandArea}>
            <Image source={saylaniLogo} style={styles.logo} resizeMode="contain" accessibilityLabel="Saylani" alt="Saylani logo" />
            <View style={styles.brandAccent} />
            <Text style={styles.eyebrow}>FIELD OPERATIONS</Text>
            <Text style={styles.headline}>Welcome back</Text>
            <Text style={styles.description}>Sign in with your assigned rider account to manage visits and collections.</Text>
          </View>

          <Surface style={styles.formCard}>
            <View style={styles.formHeading}>
              <View style={styles.formIcon}><Icon name="person-outline" size={21} color={colors.brand} /></View>
              <View style={styles.formHeadingText}>
                <Text style={styles.formTitle}>Rider sign in</Text>
                <Text style={styles.formCaption}>Your work account is provided by your administrator.</Text>
              </View>
            </View>
            <TextField
              label="Work email"
              icon="mail-outline"
              value={email}
              onChangeText={setEmail}
              placeholder="name@example.com"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
            />
            <TextField
              label="Password"
              icon="lock-closed-outline"
              value={password}
              onChangeText={setPassword}
              placeholder="Enter your password"
              secure
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={submit}
            />
            {error ? <View accessibilityRole="alert" style={styles.errorBox}><Icon name="alert-circle-outline" size={19} color={colors.danger} /><Text style={styles.errorText}>{error}</Text></View> : null}
            <AppButton title="Sign in securely" icon="arrow-forward" loading={loading} onPress={submit} style={styles.signInButton} />
            <View style={styles.secureNote}><Icon name="shield-checkmark-outline" size={16} color={colors.success} /><Text style={styles.secureText}>Your session is stored securely on this device.</Text></View>
          </Surface>

          {privacyPolicyUrl ? <Text onPress={() => Linking.openURL(privacyPolicyUrl)} accessibilityRole="link" style={styles.privacy}>Privacy policy</Text> : null}
          <Text style={styles.footer}>Saylani Rider · Authorized field staff only</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: 26 },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: page.paddingHorizontal },
  brandArea: { alignItems: 'center', marginBottom: 23 },
  logo: { width: 220, height: 62 },
  brandAccent: { width: 42, height: 4, backgroundColor: colors.accent, borderRadius: radii.pill, marginTop: 17, marginBottom: 19 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '800', letterSpacing: 1.8 },
  headline: { color: colors.ink, fontSize: 29, fontWeight: '800', letterSpacing: -0.5, marginTop: 7 },
  description: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 8, maxWidth: 360 },
  formCard: { padding: 20, borderRadius: radii.lg },
  formHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  formIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' },
  formHeadingText: { flex: 1 },
  formTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  formCaption: { color: colors.muted, fontSize: 12, marginTop: 3, lineHeight: 17 },
  errorBox: { backgroundColor: colors.dangerSoft, borderRadius: radii.sm, padding: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 16 },
  errorText: { color: colors.danger, flex: 1, fontSize: 13, lineHeight: 19 },
  signInButton: { marginTop: 20 },
  secureNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 17 },
  secureText: { color: colors.muted, fontSize: 12 },
  privacy: { color: colors.brand, textAlign: 'center', fontWeight: '700', fontSize: 13, padding: 14 },
  footer: { color: colors.faint, fontSize: 11, textAlign: 'center', marginTop: 12 },
});
