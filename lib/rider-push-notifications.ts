import 'server-only';
import type { PoolClient } from 'pg';
import { getDatabasePool } from '@/lib/db';

type ExpoTicket = { status?: string; id?: string; details?: { error?: string } };
type ExpoReceipt = { status?: string; details?: { error?: string } };

const EXPO_API = 'https://exp.host/--/api/v2/push';
const RETRY_LIMIT = 8;
const backoffMinutes = (attempt: number) => Math.min(360, 2 ** Math.max(0, attempt - 1));

export async function enqueueRiderTaskPush(
  client: Pick<PoolClient, 'query'>,
  eventKey: string,
  teamId: string,
  taskId: string,
  title: string,
  body: string,
) {
  await client.query(
    `INSERT INTO rider_notification_outbox(event_key,team_id,task_id,title,body,payload)
     VALUES($1,$2,$3,$4,$5,jsonb_build_object('taskId',$6::text))
     ON CONFLICT(event_key) DO NOTHING`,
    [eventKey, teamId, taskId, title.slice(0, 120), body.slice(0, 240), taskId],
  );
}

async function expoRequest(path: string, body: unknown) {
  const response = await fetch(`${EXPO_API}/${path}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Expo push service returned HTTP ${response.status}.`);
  return response.json() as Promise<{ data?: unknown }>;
}

async function checkPushReceipts() {
  const pool = getDatabasePool();
  const { rows } = await pool.query<{ delivery_id: number; expo_ticket_id: string; device_id: string; attempts: number }>(
    `SELECT delivery_id,expo_ticket_id,device_id,attempts FROM rider_push_deliveries
     WHERE status='accepted' AND expo_ticket_id IS NOT NULL AND receipt_checked_at IS NULL
       AND updated_at <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
     ORDER BY delivery_id LIMIT 1000`,
  );
  for (let offset = 0; offset < rows.length; offset += 1000) {
    const batch = rows.slice(offset, offset + 1000);
    try {
      const result = await expoRequest('getReceipts', { ids: batch.map((row) => row.expo_ticket_id) });
      const receipts = (result.data || {}) as Record<string, ExpoReceipt>;
      for (const row of batch) {
        const receipt = receipts[row.expo_ticket_id];
        if (!receipt) continue;
        const code = receipt.details?.error || null;
        if (receipt.status === 'ok') {
          await pool.query(`UPDATE rider_push_deliveries SET status='delivered',receipt_checked_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP,last_error_code=NULL WHERE delivery_id=$1`, [row.delivery_id]);
        } else if (code === 'DeviceNotRegistered') {
          await pool.query(`UPDATE rider_push_devices SET active=FALSE,updated_at=CURRENT_TIMESTAMP WHERE device_id=$1`, [row.device_id]);
          await pool.query(`UPDATE rider_push_deliveries SET status='failed',receipt_checked_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP,last_error_code=$2 WHERE delivery_id=$1`, [row.delivery_id, code]);
        } else {
          await pool.query(`UPDATE rider_push_deliveries SET status=CASE WHEN attempts >= $2 THEN 'failed' ELSE 'pending' END,expo_ticket_id=NULL,receipt_checked_at=CURRENT_TIMESTAMP,next_attempt_at=CURRENT_TIMESTAMP + ($3::text || ' minutes')::interval,updated_at=CURRENT_TIMESTAMP,last_error_code=$4 WHERE delivery_id=$1`, [row.delivery_id, RETRY_LIMIT, String(backoffMinutes(row.attempts)), code || 'ReceiptError']);
        }
      }
    } catch {
      // Keep accepted tickets eligible for a later receipt lookup; no token or response body is logged.
      await pool.query(`UPDATE rider_push_deliveries SET updated_at=CURRENT_TIMESTAMP WHERE delivery_id=ANY($1::bigint[])`, [batch.map((row) => row.delivery_id)]);
    }
  }
}

export async function dispatchQueuedRiderPushes(options: { eventKey?: string; checkReceipts?: boolean } = {}) {
  const pool = getDatabasePool();
  try {
    if (options.checkReceipts !== false) await checkPushReceipts();
    await pool.query(
      `INSERT INTO rider_push_deliveries(event_key,device_id)
       SELECT outbox.event_key,device.device_id
       FROM rider_notification_outbox outbox
       JOIN rider_push_devices device ON device.team_id=outbox.team_id AND device.active=TRUE
       WHERE outbox.completed_at IS NULL AND outbox.next_attempt_at <= CURRENT_TIMESTAMP
         AND outbox.created_at >= CURRENT_TIMESTAMP - INTERVAL '7 days'
         AND ($1::text IS NULL OR outbox.event_key=$1)
       ON CONFLICT(event_key,device_id) DO NOTHING`,
      [options.eventKey || null],
    );

    const client = await pool.connect();
    let claimed: Array<{ delivery_id: number; event_key: string; device_id: string; expo_push_token: string; title: string; body: string; payload: unknown; attempts: number }> = [];
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `WITH claimable AS (
           SELECT delivery.delivery_id FROM rider_push_deliveries delivery
           WHERE ((delivery.status='pending' AND delivery.next_attempt_at <= CURRENT_TIMESTAMP)
              OR (delivery.status='sending' AND delivery.updated_at < CURRENT_TIMESTAMP - INTERVAL '2 minutes'))
             AND ($1::text IS NULL OR delivery.event_key=$1)
           ORDER BY delivery.delivery_id FOR UPDATE SKIP LOCKED LIMIT 100
         )
        UPDATE rider_push_deliveries delivery
        SET status='sending',
        attempts=delivery.attempts+1,
        updated_at=CURRENT_TIMESTAMP
         FROM claimable,rider_push_devices device,rider_notification_outbox outbox
         WHERE delivery.delivery_id=claimable.delivery_id AND device.device_id=delivery.device_id
           AND outbox.event_key=delivery.event_key AND device.active=TRUE
         RETURNING delivery.delivery_id,delivery.event_key,delivery.device_id,device.expo_push_token,
           outbox.title,outbox.body,outbox.payload,delivery.attempts`,
         [options.eventKey || null],
      );
      claimed = result.rows;
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }

    if (claimed.length) {
      try {
        const result = await expoRequest('send', claimed.map((row) => ({
          to: row.expo_push_token,
          title: row.title,
          body: row.body,
          data: row.payload,
          sound: 'default',
          channelId: 'rider-task-updates',
          priority: 'high',
        })));
        const tickets = Array.isArray(result.data) ? result.data as ExpoTicket[] : [result.data as ExpoTicket];
        for (const [index, row] of claimed.entries()) {
          const ticket = tickets[index];
          if (ticket?.status === 'ok' && ticket.id) {
            await pool.query(`UPDATE rider_push_deliveries SET status='accepted',expo_ticket_id=$2,receipt_checked_at=NULL,updated_at=CURRENT_TIMESTAMP,last_error_code=NULL WHERE delivery_id=$1`, [row.delivery_id, ticket.id]);
          } else {
            const code = ticket?.details?.error || (ticket ? 'PushRejected' : 'MissingPushTicket');
            const terminal = row.attempts >= RETRY_LIMIT || code === 'DeviceNotRegistered';
            if (code === 'DeviceNotRegistered') await pool.query(`UPDATE rider_push_devices SET active=FALSE,updated_at=CURRENT_TIMESTAMP WHERE device_id=$1`, [row.device_id]);
            await pool.query(`UPDATE rider_push_deliveries SET status=$2,next_attempt_at=CURRENT_TIMESTAMP + ($3::text || ' minutes')::interval,updated_at=CURRENT_TIMESTAMP,last_error_code=$4 WHERE delivery_id=$1`, [row.delivery_id, terminal ? 'failed' : 'pending', String(backoffMinutes(row.attempts)), code]);
          }
        }
      } catch {
        for (const row of claimed) {
          const terminal = row.attempts >= RETRY_LIMIT;
          await pool.query(`UPDATE rider_push_deliveries SET status=$2, next_attempt_at=CURRENT_TIMESTAMP + ($3::text || ' minutes')::interval, updated_at=CURRENT_TIMESTAMP,last_error_code='PushServiceUnavailable' WHERE delivery_id=$1`, [row.delivery_id, terminal ? 'failed' : 'pending', String(backoffMinutes(row.attempts))]);
        }
      }
    }

    await pool.query(
      `UPDATE rider_notification_outbox outbox SET completed_at=CURRENT_TIMESTAMP
       WHERE outbox.completed_at IS NULL
         AND EXISTS(SELECT 1 FROM rider_push_deliveries delivery WHERE delivery.event_key=outbox.event_key)
         AND NOT EXISTS(SELECT 1 FROM rider_push_deliveries delivery WHERE delivery.event_key=outbox.event_key AND delivery.status IN ('pending','sending','accepted'))`,
    );
    return true;
  } catch (error) {
    console.error('Rider push dispatch deferred.', error instanceof Error ? error.message : 'Unknown error.');
    return false;
  }
}
