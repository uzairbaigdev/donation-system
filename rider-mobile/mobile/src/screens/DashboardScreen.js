import React from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import saylaniLogo from '../../assets/saylani-logo.png';
import TaskCard from '../components/TaskCard';
import Icon from '../components/Icon';
import NotificationBell from '../components/NotificationBell';
import { EmptyState, SectionTitle, Surface } from '../components/ui';
import { colors, page, radii } from '../theme';
import { isOpenTask } from '../utils/tasks';

const money = (amount) => `PKR ${Number(amount || 0).toLocaleString('en-US')}`;

function StatCard({ icon, label, value, tone = 'green', onPress }) {
  const toneStyle = tone === 'blue' ? styles.statIconBlue : tone === 'gold' ? styles.statIconGold : styles.statIconGreen;
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} activeOpacity={0.8} onPress={onPress} style={styles.statCardTouch}>
      <Surface style={styles.statCard}>
        <View style={[styles.statIcon, toneStyle]}><Icon name={icon} size={19} color={tone === 'blue' ? colors.info : tone === 'gold' ? colors.warning : colors.brand} /></View>
        <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </Surface>
    </TouchableOpacity>
  );
}

export default function DashboardScreen({ state, tasks, collections, refreshing, onRefresh, onOpenTasks, onOpenTaskFilter, onOpenCollections, token, reload, conditionEnabled, onOpenNotifications, unreadCount }) {
  const openTaskList = tasks.filter(isOpenTask);
  const openTaskCount = openTaskList.length;
  const totalCollected = state.summary?.collectionTotal ?? collections.reduce((sum, item) => sum + Number(item.amt || 0), 0);
  const name = state.profile?.full_name?.trim().split(/\s+/)[0] || 'Rider';
  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} colors={[colors.brand]} />}
      showsVerticalScrollIndicator={false}>
      <View style={styles.page}>
        <View style={styles.header}>
          <Image source={saylaniLogo} style={styles.logo} resizeMode="contain" accessibilityLabel="Saylani" alt="Saylani logo" />
          <View style={styles.headerActions}>
            <NotificationBell count={unreadCount} onPress={onOpenNotifications} />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Refresh dashboard" onPress={onRefresh} style={styles.refreshButton}>
              <Icon name="refresh-outline" size={20} color={colors.brand} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.welcomeRow}>
          <View style={styles.welcomeCopy}>
            <Text style={styles.eyebrow}>RIDER DASHBOARD</Text>
            <Text style={styles.greeting}>Salaam, {name}</Text>
            <Text style={styles.subtitle}>Your field work at a glance.</Text>
          </View>
          <View style={styles.avatar}><Text style={styles.avatarText}>{name.slice(0, 1).toUpperCase()}</Text></View>
        </View>

        <View style={styles.zoneStrip}>
          <View style={styles.zoneIcon}><Icon name="navigate" size={16} color={colors.brand} /></View>
          <View style={styles.zoneCopy}><Text style={styles.zoneLabel}>ASSIGNED CITY</Text><Text style={styles.zoneValue} numberOfLines={1}>{state.profile?.city_name || 'No city assigned'}</Text></View>
          <View style={styles.liveDot} /><Text style={styles.liveText}>Live</Text>
        </View>

        <View style={styles.statsGrid}>
          <StatCard icon="list-outline" label="Open tasks" value={openTaskCount} onPress={() => onOpenTaskFilter('Open')} />
          <StatCard icon="cube-outline" label="Active boxes" value={state.summary?.activeBoxes || 0} tone="blue" onPress={() => onOpenTaskFilter('Open')} />
          <StatCard icon="receipt-outline" label="Collections" value={state.summary?.collectionCount ?? collections.length} tone="gold" onPress={() => onOpenTaskFilter('Open', 'Scheduled Collection')} />
          <StatCard icon="wallet-outline" label="Collected" value={money(totalCollected)} onPress={onOpenCollections} />
        </View>

        <SectionTitle title="Assigned tasks" caption={openTaskList.length ? `${openTaskList.length} open task${openTaskList.length === 1 ? '' : 's'} from your branch` : 'Your tasks will appear here'} action={openTaskList.length ? <TouchableOpacity accessibilityRole="button" onPress={onOpenTasks} style={styles.seeAll}><Text style={styles.seeAllText}>See all</Text><Icon name="chevron-forward" size={16} color={colors.brand} /></TouchableOpacity> : null} />
        {openTaskList.length ? openTaskList.slice(0, 2).map((task) => <TaskCard key={task.id} task={task} token={token} reload={reload} conditionEnabled={conditionEnabled} />) : (
          <EmptyState icon="sunny-outline" title="You’re all caught up" description="New tasks assigned to you will show up here." />
        )}

        <View style={styles.footerNote}><Icon name="sync-outline" size={15} color={colors.muted} /><Text style={styles.footerText}>Task updates sync with your operations team.</Text></View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingBottom: 26 },
  page: { width: '100%', maxWidth: page.maxWidth, alignSelf: 'center', paddingHorizontal: page.paddingHorizontal },
  header: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: colors.border },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 150, height: 42 },
  refreshButton: { width: 43, height: 43, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  welcomeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 25 },
  welcomeCopy: { flex: 1 },
  eyebrow: { color: colors.brand, fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
  greeting: { color: colors.ink, fontSize: 27, fontWeight: '900', letterSpacing: -0.5, marginTop: 5 },
  subtitle: { color: colors.muted, fontSize: 14, marginTop: 5 },
  avatar: { width: 47, height: 47, borderRadius: 17, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
  avatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  zoneStrip: { minHeight: 61, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surfaceSoft, borderRadius: radii.md, paddingHorizontal: 12, marginTop: 19 },
  zoneIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  zoneCopy: { flex: 1 },
  zoneLabel: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 0.9 },
  zoneValue: { color: colors.ink, fontWeight: '700', fontSize: 13, marginTop: 2 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success },
  liveText: { color: colors.success, fontSize: 11, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  statCardTouch: { flexGrow: 1, flexBasis: '46%', minWidth: 135 },
  statCard: { minHeight: 119, padding: 13, borderRadius: radii.md },
  statIcon: { width: 33, height: 33, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  statIconGreen: { backgroundColor: colors.successSoft },
  statIconBlue: { backgroundColor: colors.infoSoft },
  statIconGold: { backgroundColor: colors.warningSoft },
  statValue: { color: colors.ink, fontSize: 21, fontWeight: '900', marginTop: 10 },
  statLabel: { color: colors.muted, fontSize: 12, fontWeight: '600', marginTop: 2 },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 6, paddingLeft: 8 },
  seeAllText: { color: colors.brand, fontSize: 13, fontWeight: '700' },
  footerNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 22, paddingHorizontal: 10 },
  footerText: { color: colors.muted, fontSize: 11 },
});
