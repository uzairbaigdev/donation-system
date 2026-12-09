import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppButton, StatusBadge, Surface, TextField } from './ui';
import Icon from './Icon';
import { request } from '../api';
import { colors, radii } from '../theme';

const COINS = [1, 2, 5, 10];
const NOTES = [10, 20, 50, 100, 500, 1000, 5000];
const money = (amount) => `PKR ${Number(amount || 0).toLocaleString('en-US')}`;

function ProgressTrack({ stage, collection, status }) {
  const labels = collection ? ['Assigned', 'On the way', 'Arrived', 'Counting'] : ['Assigned', 'On the way', 'Arrived'];
  const complete = status === 'Completed';
  const current = Math.min(Math.max(stage, 0), labels.length - 1);
  return (
    <View accessibilityLabel={`Task progress: ${complete ? 'completed' : labels[current]}`} style={styles.track}>
      {labels.map((label, index) => {
        const reached = complete || index <= current;
        return (
          <View key={label} style={styles.trackItem}>
            <View style={[styles.trackDot, reached && styles.trackDotActive, complete && styles.trackDotComplete]}>
              {complete && index === labels.length - 1 ? <Icon name="checkmark" size={12} color="#FFFFFF" /> : <Text style={[styles.trackNumber, reached && styles.trackNumberActive]}>{index + 1}</Text>}
            </View>
            <Text numberOfLines={1} style={[styles.trackLabel, reached && styles.trackLabelActive]}>{label}</Text>
            {index < labels.length - 1 ? <View style={[styles.trackLine, reached && index < current && styles.trackLineActive]} /> : null}
          </View>
        );
      })}
    </View>
  );
}

function CashQuantity({ label, value, onChangeText }) {
  return (
    <View style={styles.cashQuantity}>
      <Text style={styles.cashLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={`${label} quantity`}
        style={styles.cashInput}
        keyboardType="number-pad"
        value={value}
        onChangeText={(text) => onChangeText(text.replace(/\D/g, '').slice(0, 9))}
        placeholder="0"
        placeholderTextColor={colors.faint}
        selectTextOnFocus
      />
    </View>
  );
}

export default function TaskCard({ task, token, reload, conditionEnabled, highlighted = false }) {
  const [counts, setCounts] = useState({});
  const [visitNote, setVisitNote] = useState('');
  const [skipReason, setSkipReason] = useState('');
  const sourceCondition = task.boxCondition || '';
  const sourceConditionNote = task.boxConditionNote || '';
  const [conditionDraft, setConditionDraft] = useState(null);
  const hasCurrentConditionDraft = conditionDraft?.taskId === task.id
    && conditionDraft.sourceCondition === sourceCondition
    && conditionDraft.sourceConditionNote === sourceConditionNote;
  const condition = hasCurrentConditionDraft ? conditionDraft.condition : sourceCondition;
  const conditionNote = hasCurrentConditionDraft ? conditionDraft.conditionNote : sourceConditionNote;
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const collection = task.type === 'Scheduled Collection';
  const stage = Number(task.stage) || 0;
  const done = task.status === 'Completed' || task.status === 'Cancelled';
  const countValues = useMemo(() => ({
    coins: COINS.reduce((total, denomination) => total + denomination * Number(counts[`coin_${denomination}`] || 0), 0),
    notes: NOTES.reduce((total, denomination) => total + denomination * Number(counts[`note_${denomination}`] || 0), 0),
  }), [counts]);
  const nextLabel = collection ? ['On the way', 'Arrived', 'Start cash count'][Math.min(stage, 2)] : ['On the way', 'Arrived'][Math.min(stage, 1)];
  const nextStage = task.status === 'Skipped' ? stage : stage + 1;

  const updateConditionDraft = (nextCondition, nextConditionNote) => setConditionDraft({
    taskId: task.id,
    sourceCondition,
    sourceConditionNote,
    condition: nextCondition,
    conditionNote: nextConditionNote,
  });

  const perform = async (path, body, success) => {
    setBusy(true);
    setFeedback(null);
    try {
        const result = await request(`/api/tasks/${encodeURIComponent(task.id)}/${path}`, token, { ...body, taskType: task.type, taskStatus: task.status });
      try {
        await reload();
      } catch (refreshError) {
        if (result?.actionSaved) {
          setFeedback({ type: 'success', text: path === 'submit' ? 'Collection saved. Refresh to update the task status.' : 'Update saved. Refresh to show the latest task state.' });
          return;
        }
        throw refreshError;
      }
      setFeedback({ type: 'success', text: success });
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Could not save this update. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const updateCount = (key, value) => setCounts((current) => ({ ...current, [key]: value }));
  const allCounts = Object.fromEntries([
    ...COINS.map((denomination) => [`coin_${denomination}`, Number(counts[`coin_${denomination}`] || 0)]),
    ...NOTES.map((denomination) => [`note_${denomination}`, Number(counts[`note_${denomination}`] || 0)]),
  ]);

  return (
    <Surface style={[styles.card, highlighted && styles.cardHighlighted]}>
      <View style={styles.cardTop}>
        <View style={styles.taskIdentity}>
          <Text style={styles.taskId}>{task.id}</Text>
          <Text style={styles.taskDate}>{task.date || 'Date not provided'}</Text>
        </View>
        <StatusBadge label={task.status} />
      </View>
      <Text style={styles.taskTitle}>{task.type || 'Field task'}</Text>
      <View style={styles.detailLine}><Icon name="cube-outline" size={16} color={colors.muted} /><Text style={styles.detailText}>{task.box || 'Box not provided'}</Text></View>
      <View style={styles.detailLine}><Icon name="location-outline" size={16} color={colors.muted} /><Text style={styles.detailText}>{task.loc || 'Location not provided'}</Text></View>

      <ProgressTrack stage={stage} collection={collection} status={task.status} />

      {conditionEnabled && task.status !== 'Cancelled' ? (
        <View style={styles.subsection}>
          <View style={styles.subsectionHeading}>
            <View style={styles.subsectionIcon}><Icon name="cube" size={17} color={colors.brand} /></View>
            <View style={styles.subsectionTitleWrap}>
              <Text style={styles.subsectionTitle}>Box condition</Text>
              <Text style={styles.subsectionHint}>{done ? (task.boxCondition ? `Final condition: ${task.boxCondition}` : 'Task completed; box condition is locked') : task.status !== 'In Progress' ? 'Start or resume the task to report box condition' : task.boxCondition ? `Last report: ${task.boxCondition}` : 'Record the condition during your visit'}</Text>
            </View>
          </View>
          <View style={styles.choiceRow}>
            {['Fresh', 'Damaged'].map((value) => {
              const selected = condition === value;
              const isDamaged = value === 'Damaged';
              return (
                <TouchableOpacity
                  key={value}
                  accessibilityRole="radio"
                  accessibilityLabel={`${value}${done ? ', disabled because task is complete' : ''}`}
                  accessibilityState={{ selected, disabled: done || task.status !== 'In Progress' }}
                  disabled={done || task.status !== 'In Progress' || busy}
                  onPress={() => updateConditionDraft(value, conditionNote)}
                  style={[styles.choice, selected && (isDamaged ? styles.choiceDamaged : styles.choiceFresh), (done || task.status !== 'In Progress') && styles.choiceDisabled]}>
                  <Icon name={isDamaged ? 'warning-outline' : 'checkmark-circle-outline'} size={18} color={selected ? '#FFFFFF' : (isDamaged ? colors.warning : colors.brand)} />
                  <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{value}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {condition === 'Damaged' ? <TextField label="Damage details" value={conditionNote} onChangeText={(value) => updateConditionDraft(condition, value)} placeholder="Describe the damage" maxLength={500} multiline editable={!done && task.status === 'In Progress' && !busy} /> : null}
          {!done ? <AppButton title="Save condition" icon="save-outline" variant="outline" loading={busy} disabled={task.status !== 'In Progress' || !condition || (condition === 'Damaged' && !conditionNote.trim())} onPress={() => perform('condition', { conditionStatus: condition, conditionNote: condition === 'Damaged' ? conditionNote.trim() : '' }, 'Box condition saved.')} style={styles.actionButton} /> : null}
        </View>
      ) : null}

      {!done && ((collection && stage < 3) || (!collection && stage < 2)) ? (
        <AppButton title={nextLabel} icon="navigate-outline" loading={busy} onPress={() => perform('progress', { stage: nextStage }, `${nextLabel} update saved.`)} style={styles.actionButton} />
      ) : null}

      {!done && collection && stage >= 3 ? (
        <View style={styles.subsection}>
          <View style={styles.subsectionHeading}>
            <View style={styles.subsectionIcon}><Icon name="cash-outline" size={18} color={colors.brand} /></View>
            <View style={styles.subsectionTitleWrap}>
              <Text style={styles.subsectionTitle}>Cash count</Text>
              <Text style={styles.subsectionHint}>Enter the quantity for each denomination</Text>
            </View>
          </View>
          <Text style={styles.denominationHeading}>Coins</Text>
          <View style={styles.cashGrid}>{COINS.map((value) => <CashQuantity key={`coin_${value}`} label={`Rs ${value}`} value={counts[`coin_${value}`] || ''} onChangeText={(text) => updateCount(`coin_${value}`, text)} />)}</View>
          <Text style={styles.denominationHeading}>Notes</Text>
          <View style={styles.cashGrid}>{NOTES.map((value) => <CashQuantity key={`note_${value}`} label={`Rs ${value.toLocaleString('en-US')}`} value={counts[`note_${value}`] || ''} onChangeText={(text) => updateCount(`note_${value}`, text)} />)}</View>
          <View style={styles.totalPanel}>
            <Text style={styles.totalCaption}>Collection total</Text>
            <Text accessibilityLabel={`Collection total ${money(countValues.coins + countValues.notes)}`} style={styles.totalAmount}>{money(countValues.coins + countValues.notes)}</Text>
          </View>
          <TextField label="Collection note (optional)" value={visitNote} onChangeText={setVisitNote} placeholder="Add a note for the reviewer" maxLength={500} multiline />
          <AppButton
            title="Submit collection"
            icon="cloud-upload-outline"
            loading={busy}
            disabled={countValues.coins + countValues.notes <= 0 || (conditionEnabled && (!condition || (condition === 'Damaged' && !conditionNote.trim())))}
            onPress={() => perform('submit', { counts: allCounts, note: visitNote, conditionStatus: condition, conditionNote: condition === 'Damaged' ? conditionNote.trim() : '' }, 'Collection submitted for review.')}
            style={styles.actionButton}
          />
        </View>
      ) : null}

      {!done && !collection && stage >= 2 ? (
        <View style={styles.subsection}>
          <TextField label="Visit note (optional)" value={visitNote} onChangeText={setVisitNote} placeholder="Add a note about this visit" maxLength={500} multiline />
        <AppButton title="Complete visit" icon="checkmark-circle-outline" variant="primary" loading={busy} onPress={() => perform('complete', { reason: visitNote.trim(), ...(condition && condition !== task.boxCondition ? { conditionStatus: condition, conditionNote: condition === 'Damaged' ? conditionNote.trim() : '' } : {}) }, 'Visit marked complete.')} style={styles.actionButton} />
        </View>
      ) : null}

      {!done && stage >= (collection ? 3 : 2) ? (
        <View style={styles.skipArea}>
          <TextField label="Skip reason" value={skipReason} onChangeText={setSkipReason} placeholder="Required if you cannot complete this task" maxLength={500} />
          <AppButton title="Skip task" icon="return-up-forward-outline" variant="quiet" loading={busy} disabled={!skipReason.trim()} onPress={() => perform('skip', { reason: skipReason.trim() }, 'Task marked as skipped.')} style={styles.actionButton} />
        </View>
      ) : null}

      {done ? <View style={styles.closedMessage}><Icon name="checkmark-circle" size={17} color={colors.success} /><Text style={styles.closedText}>{task.status === 'Completed' ? 'This task is complete.' : 'This task is closed.'}</Text></View> : null}
      {feedback ? <View accessibilityRole="alert" style={[styles.feedback, feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError]}><Icon name={feedback.type === 'success' ? 'checkmark-circle-outline' : 'alert-circle-outline'} size={18} color={feedback.type === 'success' ? colors.success : colors.danger} /><Text style={[styles.feedbackText, feedback.type === 'error' && styles.feedbackTextError]}>{feedback.text}</Text></View> : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 12, padding: 17, borderRadius: radii.lg },
  cardHighlighted: { borderColor: colors.brand, borderWidth: 2 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  taskIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  taskId: { color: colors.brand, fontSize: 12, fontWeight: '800' },
  taskDate: { color: colors.muted, fontSize: 12 },
  taskTitle: { color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 15 },
  detailLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 8 },
  detailText: { color: colors.muted, fontSize: 13, lineHeight: 18, flex: 1 },
  track: { flexDirection: 'row', marginTop: 20, marginBottom: 8 },
  trackItem: { flex: 1, alignItems: 'center', position: 'relative' },
  trackDot: { width: 25, height: 25, borderRadius: 13, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  trackDotActive: { backgroundColor: colors.surfaceSoft, borderColor: colors.brand },
  trackDotComplete: { backgroundColor: colors.success, borderColor: colors.success },
  trackNumber: { color: colors.faint, fontSize: 10, fontWeight: '700' },
  trackNumberActive: { color: colors.brand },
  trackLabel: { color: colors.faint, fontSize: 10, textAlign: 'center', marginTop: 6 },
  trackLabelActive: { color: colors.brandDeep, fontWeight: '700' },
  trackLine: { position: 'absolute', height: 2, backgroundColor: colors.border, top: 12, left: '58%', right: '-42%' },
  trackLineActive: { backgroundColor: colors.brand },
  subsection: { borderTopWidth: 1, borderColor: colors.border, marginTop: 17, paddingTop: 16 },
  subsectionHeading: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 8 },
  subsectionIcon: { width: 35, height: 35, borderRadius: 11, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' },
  subsectionTitleWrap: { flex: 1 },
  subsectionTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  subsectionHint: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 2 },
  choiceRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  choice: { flex: 1, minHeight: 46, borderRadius: radii.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7 },
  choiceFresh: { backgroundColor: colors.brand, borderColor: colors.brand },
  choiceDamaged: { backgroundColor: colors.warning, borderColor: colors.warning },
  choiceDisabled: { opacity: 0.55 },
  choiceText: { color: colors.ink, fontWeight: '700', fontSize: 13 },
  choiceTextSelected: { color: '#FFFFFF' },
  actionButton: { marginTop: 13 },
  denominationHeading: { color: colors.muted, fontSize: 12, fontWeight: '800', marginTop: 16, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.8 },
  cashGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cashQuantity: { width: '23%', minWidth: 65, flexGrow: 1, alignItems: 'center', backgroundColor: colors.background, borderRadius: radii.sm, borderWidth: 1, borderColor: colors.border, paddingVertical: 7, paddingHorizontal: 5 },
  cashLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  cashInput: { width: '100%', paddingVertical: 5, textAlign: 'center', color: colors.ink, fontSize: 17, fontWeight: '700' },
  totalPanel: { backgroundColor: colors.surfaceSoft, borderRadius: radii.md, padding: 15, marginTop: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  totalCaption: { color: colors.brandDeep, fontSize: 13, fontWeight: '700' },
  totalAmount: { color: colors.brandDeep, fontSize: 20, fontWeight: '900' },
  skipArea: { borderTopWidth: 1, borderColor: colors.border, marginTop: 16, paddingTop: 4 },
  closedMessage: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: colors.successSoft, padding: 12, borderRadius: radii.sm, marginTop: 14 },
  closedText: { color: colors.success, fontSize: 13, fontWeight: '700' },
  feedback: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12, borderRadius: radii.sm, marginTop: 13 },
  feedbackSuccess: { backgroundColor: colors.successSoft },
  feedbackError: { backgroundColor: colors.dangerSoft },
  feedbackText: { color: colors.success, fontSize: 12, lineHeight: 18, flex: 1 },
  feedbackTextError: { color: colors.danger },
});
