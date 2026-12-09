import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import TaskCard from '../components/TaskCard';
import Icon from '../components/Icon';
import NotificationBell from '../components/NotificationBell';
import { EmptyState, Surface } from '../components/ui';
import { colors, page, radii } from '../theme';
import { filterTasks, sortTasksNewestFirst } from '../utils/tasks';

const FILTERS = ['All', 'Open', 'Completed'];

export default function TasksScreen({ tasks, initialFilter = 'All', taskTypeFilter = null, token, reload, conditionEnabled, refreshing, onRefresh, onOpenNotifications, unreadCount, selectedTaskId }) {
  const [filter, setFilter] = useState(initialFilter);
  const scrollRef = useRef(null);
  const taskOffsets = useRef({});
  const activeFilter = selectedTaskId ? 'All' : filter;
  useEffect(() => {
    if (!selectedTaskId) return;
    const timer = setTimeout(() => {
      const offset = taskOffsets.current[selectedTaskId];
      if (typeof offset === 'number') scrollRef.current?.scrollTo({ y: Math.max(0, offset - 16), animated: true });
    }, 120);
    return () => clearTimeout(timer);
  }, [selectedTaskId, tasks]);
  const visibleTasks = useMemo(() => {
    const orderedTasks = sortTasksNewestFirst(tasks);
    const byStatus = filterTasks(orderedTasks, activeFilter);
    return taskTypeFilter ? byStatus.filter((task) => task.type === taskTypeFilter) : byStatus;
  }, [activeFilter, tasks, taskTypeFilter]);

  return (
    <ScrollView ref={scrollRef} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} colors={[colors.brand]} />}>
      <View style={styles.page}>
        <View style={styles.heading}>
          <View style={styles.headingIcon}><Icon name="clipboard-outline" size={21} color={colors.brand} /></View>
          <View style={styles.headingCopy}><Text style={styles.title}>My tasks</Text><Text style={styles.subtitle}>Update visits and submit your field work.</Text></View>
          <NotificationBell count={unreadCount} onPress={onOpenNotifications} />
        </View>
        <View accessibilityRole="tablist" style={styles.filters}>
          {FILTERS.map((value) => {
            const selected = activeFilter === value;
            return <TouchableOpacity key={value} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => setFilter(selectedTaskId ? 'All' : value)} style={[styles.filter, selected && styles.filterSelected]}><Text style={[styles.filterText, selected && styles.filterTextSelected]}>{value}</Text></TouchableOpacity>;
          })}
        </View>
        {!conditionEnabled ? <Surface style={styles.featureNotice}><Icon name="information-circle-outline" size={19} color={colors.info} /><Text style={styles.featureNoticeText}>Box condition reporting is not enabled on this server yet. Contact your administrator.</Text></Surface> : null}
        {visibleTasks.length ? visibleTasks.map((task) => <View key={task.id} onLayout={(event) => { taskOffsets.current[task.id] = event.nativeEvent.layout.y; }}><TaskCard task={task} token={token} reload={reload} conditionEnabled={conditionEnabled} highlighted={task.id === selectedTaskId} /></View>) : (
          <EmptyState
            icon={filter === 'Completed' ? 'checkmark-done-outline' : 'clipboard-outline'}
            title={filter === 'Completed' ? 'No completed tasks yet' : filter === 'Open' ? 'No open tasks' : 'No tasks assigned'}
            description={taskTypeFilter ? 'New collection tasks assigned to you will appear here.' : filter === 'All' ? 'When your branch assigns work, it will appear here.' : 'Try another filter or check back after your next update.'}
          />
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingBottom: 28 },
  page: { width: '100%', maxWidth: page.maxWidth, alignSelf: 'center', paddingHorizontal: page.paddingHorizontal, paddingTop: 21 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headingIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' },
  headingCopy: { flex: 1 },
  title: { color: colors.ink, fontSize: 24, fontWeight: '900', letterSpacing: -0.3 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 3 },
  filters: { flexDirection: 'row', gap: 8, marginTop: 20 },
  filter: { paddingVertical: 9, paddingHorizontal: 15, borderRadius: radii.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  filterSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  filterText: { color: colors.muted, fontWeight: '700', fontSize: 13 },
  filterTextSelected: { color: '#FFFFFF' },
  featureNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 13, padding: 12, borderRadius: radii.sm, backgroundColor: colors.infoSoft, shadowOpacity: 0, elevation: 0 },
  featureNoticeText: { color: colors.info, flex: 1, fontSize: 12, lineHeight: 17 },
});
