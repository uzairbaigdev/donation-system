import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from '../components/Icon';
import { EmptyState, Surface } from '../components/ui';
import { request } from '../api';
import { colors, page, radii } from '../theme';

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Recently' : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function eventIcon(eventType) {
  if (eventType === 'task_cancelled') return 'close-circle-outline';
  if (eventType === 'collection_status_changed') return 'wallet-outline';
  if (eventType === 'task_schedule_changed') return 'calendar-outline';
  return 'clipboard-outline';
}

export default function NotificationsScreen({ token, onOpenTask, onUnreadCountChange, deliveryNotice, canOpenSettings, paused = false }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadState, setLoadState] = useState({ key: '', loading: true });
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const requestKey = `${paused ? 'paused' : 'active'}:${token || ''}`;
  const loading = !paused && (loadState.key !== requestKey || loadState.loading);

  const load = useCallback(async () => {
    if (paused) return;
    const result = await request('/api/notifications', token);
    setNotifications(Array.isArray(result.notifications) ? result.notifications : []);
    setUnreadCount(Number(result.unreadCount) || 0);
    onUnreadCountChange(Number(result.unreadCount) || 0);
    setError('');
  }, [paused, token, onUnreadCountChange]);

  useEffect(() => {
    let mounted = true;
    if (paused) {
      Promise.resolve().then(() => {
        if (!mounted) return;
        setNotifications([]);
        setUnreadCount(0);
        onUnreadCountChange(0);
        setError('');
        setLoadState({ key: requestKey, loading: false });
      });
      return () => { mounted = false; };
    }
    request('/api/notifications', token)
      .then((result) => {
        if (!mounted) return;
        setNotifications(Array.isArray(result.notifications) ? result.notifications : []);
        setUnreadCount(Number(result.unreadCount) || 0);
        onUnreadCountChange(Number(result.unreadCount) || 0);
        setError('');
      })
      .catch((requestError) => { if (mounted) setError(requestError.message || 'Notifications could not be loaded. Try again.'); })
      .finally(() => { if (mounted) setLoadState({ key: requestKey, loading: false }); });
    return () => { mounted = false; };
  }, [paused, token, onUnreadCountChange, requestKey]);

  const refresh = async () => {
    setRefreshing(true);
    try { await load(); }
    catch (requestError) { setError(requestError.message || 'Notifications could not be refreshed. Try again.'); }
    finally { setRefreshing(false); }
  };

  const markAllRead = async () => {
    if (!unreadCount || busyId) return;
    setBusyId('all');
    try {
      await request('/api/notifications/read-all', token, {});
      setNotifications((current) => current.map((item) => ({ ...item, read_at: item.read_at || new Date().toISOString() })));
      setUnreadCount(0);
      onUnreadCountChange(0);
      setError('');
    } catch (requestError) { setError(requestError.message || 'Notifications could not be updated. Try again.'); }
    finally { setBusyId(''); }
  };

  const openNotification = async (item) => {
    setBusyId(item.notification_id);
    try {
      if (!item.read_at) {
        await request(`/api/notifications/${encodeURIComponent(item.notification_id)}/read`, token, {});
        setNotifications((current) => current.map((row) => row.notification_id === item.notification_id ? { ...row, read_at: new Date().toISOString() } : row));
        const nextUnreadCount = Math.max(0, unreadCount - 1);
        setUnreadCount(nextUnreadCount);
        onUnreadCountChange(nextUnreadCount);
      }
      setError('');
      if (item.task_id) onOpenTask(item.task_id, item.notification_id);
    } catch (requestError) { setError(requestError.message || 'This notification could not be marked as read.'); }
    finally { setBusyId(''); }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />}>
      <View style={styles.page}>
        <View style={styles.heading}>
          <View style={styles.headingIcon}><Icon name="notifications-outline" size={21} color={colors.brand} /></View>
          <View style={styles.headingCopy}><Text style={styles.title}>Notifications</Text><Text style={styles.subtitle}>{unreadCount ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}` : 'You’re up to date.'}</Text></View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mark all notifications as read" disabled={!unreadCount || Boolean(busyId)} onPress={markAllRead} style={[styles.markAll, (!unreadCount || Boolean(busyId)) && styles.disabled]}>
            {busyId === 'all' ? <ActivityIndicator size="small" color={colors.brand} /> : <Text style={styles.markAllText}>Mark all read</Text>}
          </TouchableOpacity>
        </View>
        {deliveryNotice ? <Surface style={styles.deliveryNotice}><Icon name="information-circle-outline" size={18} color={colors.info} /><View style={styles.deliveryNoticeCopy}><Text style={styles.deliveryNoticeText}>{deliveryNotice}</Text>{canOpenSettings ? <TouchableOpacity accessibilityRole="button" onPress={() => Linking.openSettings()} style={styles.settingsLink}><Text style={styles.settingsLinkText}>Open notification settings</Text></TouchableOpacity> : null}</View></Surface> : null}

        {error ? <Surface style={styles.errorCard}><Icon name="alert-circle-outline" size={19} color={colors.danger} /><Text style={styles.errorText}>{error}</Text><TouchableOpacity accessibilityRole="button" onPress={refresh}><Text style={styles.retry}>Retry</Text></TouchableOpacity></Surface> : null}
        {loading ? <View style={styles.loading}><ActivityIndicator color={colors.brand} /><Text style={styles.loadingText}>Loading your notifications…</Text></View> : null}
        {!loading && paused ? <EmptyState icon="notifications-off-outline" title="Notifications paused for this demo" description="Task notifications are temporarily disabled. Your rider tasks and collections are unaffected." /> : null}
        {!loading && !paused && !error && !notifications.length ? <EmptyState icon="notifications-off-outline" title="No notifications yet" description="Task assignments and important updates will appear here." /> : null}
        {!loading ? notifications.map((item) => (
          <TouchableOpacity key={item.notification_id} accessibilityRole="button" activeOpacity={0.8} onPress={() => openNotification(item)} disabled={Boolean(busyId)}>
            <Surface style={[styles.card, !item.read_at && styles.unreadCard]}>
              <View style={[styles.iconWrap, !item.read_at && styles.iconWrapUnread]}><Icon name={eventIcon(item.event_type)} size={20} color={colors.brand} /></View>
              <View style={styles.cardCopy}>
                <View style={styles.titleRow}><Text style={styles.cardTitle}>{item.title}</Text>{!item.read_at ? <View style={styles.unreadDot} /> : null}</View>
                <Text style={styles.body}>{item.body}</Text>
                <Text style={styles.date}>{formatDate(item.created_at)}</Text>
                {item.task_id ? <Text style={styles.taskLink}>View task · {item.task_id}</Text> : null}
              </View>
            </Surface>
          </TouchableOpacity>
        )) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 26 },
  page: { width: '100%', maxWidth: page.maxWidth, alignSelf: 'center', paddingHorizontal: page.paddingHorizontal, paddingTop: 21 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 11 },
  headingIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' },
  headingCopy: { flex: 1 },
  title: { color: colors.ink, fontSize: 23, fontWeight: '900' },
  subtitle: { color: colors.muted, fontSize: 12, marginTop: 3 },
  markAll: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 7 },
  markAllText: { color: colors.brand, fontSize: 11, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  loading: { alignItems: 'center', gap: 10, paddingVertical: 40 },
  loadingText: { color: colors.muted, fontSize: 13 },
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 10, padding: 14, borderRadius: radii.md },
  unreadCard: { borderColor: '#B6D6B9', backgroundColor: '#FCFEFB' },
  iconWrap: { width: 39, height: 39, borderRadius: 13, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  iconWrapUnread: { backgroundColor: colors.successSoft },
  cardCopy: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cardTitle: { color: colors.ink, fontSize: 14, fontWeight: '800', flex: 1 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  body: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5 },
  date: { color: colors.faint, fontSize: 11, marginTop: 9 },
  taskLink: { color: colors.brand, fontSize: 12, fontWeight: '800', marginTop: 8 },
  errorCard: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.dangerSoft, padding: 12, marginTop: 12, shadowOpacity: 0 },
  deliveryNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, marginTop: 9, backgroundColor: colors.infoSoft, shadowOpacity: 0, elevation: 0 },
  deliveryNoticeCopy: { flex: 1 },
  deliveryNoticeText: { color: colors.info, fontSize: 12, lineHeight: 17 },
  settingsLink: { alignSelf: 'flex-start', paddingTop: 7, paddingBottom: 2 },
  settingsLinkText: { color: colors.brandDeep, fontSize: 11, fontWeight: '800' },
  errorText: { flex: 1, color: colors.danger, fontSize: 12, lineHeight: 17 },
  retry: { color: colors.brandDeep, fontSize: 12, fontWeight: '800' },
});
