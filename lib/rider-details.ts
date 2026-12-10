import 'server-only';
import { getDatabasePool } from './db';
import { isRetryableDatabaseLookupError } from './admin-accounts';
import type { UserSession } from './session';
import type { DataRecord } from './dashboard-types';

async function retryDatabaseLookup<T>(lookup:()=>Promise<T>):Promise<T> {
  for(let attempt=0;;attempt+=1) {
    try {
      return await lookup();
    } catch(error) {
      if(attempt>=5||!isRetryableDatabaseLookupError(error)) throw error;
      const delayMs=Math.min(250*(2**attempt),4000);
      console.warn(`Temporary database connection issue while loading Rider Details; retrying in ${delayMs}ms (retry ${attempt+1}/5).`);
      await new Promise(resolve=>setTimeout(resolve,delayMs));
    }
  }
}

export function currentReportingMonth(now=new Date()) {
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit'}).formatToParts(now);
  const year=Number(parts.find(part=>part.type==='year')!.value);const month=Number(parts.find(part=>part.type==='month')!.value);
  return `${year}-${String(month).padStart(2,'0')}`;
}
export function previousReportingMonth(now=new Date()) {
  const current=currentReportingMonth(now);
  return new Date(Date.UTC(Number(current.slice(0,4)),Number(current.slice(5,7))-2,1)).toISOString().slice(0,7);
}

export async function getRiderDetails(session:UserSession,requestedMonth?:string,now=new Date()) {
  const currentMonth=currentReportingMonth(now);
  const month=requestedMonth && /^20\d{2}-(0[1-9]|1[0-2])$/.test(requestedMonth)?requestedMonth:currentMonth;
  const start=`${month}-01`;const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),1)).toISOString().slice(0,10);
  const personJoin = '';
  const managerBranchIds = `(
    SELECT member.branch_id FROM team_members member
    WHERE member.team_id=$2 AND member.city_id=$1 AND member.branch_id IS NOT NULL
    UNION
    SELECT assignment.branch_id FROM team_member_branch_assignments assignment
    WHERE assignment.team_id=$2 AND assignment.city_id=$1
  )`;
  const isBranchAdmin = `EXISTS (
    SELECT 1 FROM team_members manager
    JOIN roles manager_role ON manager_role.role_id=manager.role_id
    WHERE manager.team_id=$2 AND manager.city_id=$1 AND manager_role.role_key IN ('branch_admin','city_manager')
  )`;
  const personScope = session.role === 'super_admin'
    ? 'TRUE'
    : session.role === 'rider'
      ? 'person.team_id=$1'
      : session.role === 'city_manager'
        ? `person.city_id=$1 AND ${isBranchAdmin} AND EXISTS (
            SELECT 1 FROM branches visible_branch
            WHERE visible_branch.branch_id=person.branch_id AND visible_branch.city_id=person.city_id
              AND visible_branch.status='active' AND visible_branch.branch_id IN ${managerBranchIds}
          )`
        : 'person.city_id=$1';
  const personParams = session.role === 'rider'
      ? [session.userId]
      : session.role === 'super_admin'
        ? []
        : session.role === 'city_manager'
          ? [session.cityId,session.userId]
          : [session.cityId];
  const boxScope=session.role==='super_admin'?'TRUE':session.role==='rider'?'EXISTS (SELECT 1 FROM riders owner WHERE owner.rider_id=box.assigned_rider_id AND owner.team_id=$1::text)':session.role==='city_manager'?`box.city_id=$1 AND ${isBranchAdmin} AND EXISTS (
    SELECT 1 FROM branch_box_assignments box_branch
    JOIN branches visible_branch ON visible_branch.branch_id=box_branch.branch_id
      AND visible_branch.city_id=box_branch.city_id AND visible_branch.status='active'
    WHERE box_branch.box_id=box.box_id AND box_branch.city_id=box.city_id
      AND visible_branch.branch_id IN ${managerBranchIds}
  )`:'box.city_id=$1';
  const pool=getDatabasePool();
  const [profiles,history,boxes,tasks]=await Promise.all([
    retryDatabaseLookup(()=>pool.query(`SELECT rider.rider_id,rider.team_id,person.full_name AS rider_name,person.email,person.phone,
      person.city_id,city.city_name,person.branch_id,branch.branch_name,
      assigned_area.area_id AS assigned_area_id,assigned_area.area_name AS assigned_area_name,
      assigned_area.area_name AS assigned_area,
      rider.employment_status,person.account_status,
      person.created_at::text AS joined_at FROM riders rider JOIN team_members person ON person.team_id=rider.team_id
      ${personJoin} LEFT JOIN cities city ON city.city_id=person.city_id
      LEFT JOIN branches branch ON branch.branch_id=person.branch_id AND branch.city_id=person.city_id
      LEFT JOIN LATERAL (SELECT area.area_id, area.area_name FROM rider_area_assignments assignment
        JOIN managed_areas area ON area.area_id=assignment.area_id AND area.city_id=assignment.city_id
        WHERE assignment.rider_id=rider.rider_id ORDER BY assignment.assigned_at DESC LIMIT 1) assigned_area ON TRUE
      WHERE ${personScope} ORDER BY person.full_name`,personParams)),
    retryDatabaseLookup(()=>pool.query(`SELECT collection.collection_id,collection.rider_id,TO_CHAR(collection.collection_date,'YYYY-MM-DD') AS collection_date,
      collection.box_id,box.area,box.location_description,collection.collection_amount_pkr::float8 AS amount_pkr,
      collection.collection_status,collection.verified_by_team_id,verifier.full_name AS verified_by_name,
      TO_CHAR(collection.verified_at AT TIME ZONE 'Asia/Karachi','YYYY-MM-DD HH24:MI') AS verified_at,
      collection.cash_handover_status,collection.deposit_status
      FROM collections collection JOIN riders rider USING(rider_id) JOIN team_members person ON person.team_id=rider.team_id
      LEFT JOIN team_members verifier ON verifier.team_id=collection.verified_by_team_id
      ${personJoin} JOIN donation_boxes box ON box.box_id=collection.box_id
      WHERE ${personScope} AND (${session.role==='rider'||session.role==='super_admin'?'TRUE':'box.city_id=$1'})
        AND (${session.role==='rider'||session.role==='super_admin'?'TRUE':'collection.city_id=$1'})
        AND collection.collection_status <> 'Voided' AND collection.is_demo_record = FALSE AND box.is_demo_record = FALSE
        AND collection.collection_date >= $${personParams.length+1}::date AND collection.collection_date < $${personParams.length+2}::date
      ORDER BY collection.collection_date DESC,collection.collection_id`,[...personParams,start,end])),
    retryDatabaseLookup(()=>pool.query(`SELECT box.box_id,box.city_id,box.area,box.box_status,box.assigned_rider_id,box.latitude::float8 AS latitude,
      box.longitude::float8 AS longitude,box.location_description,city.city_name,
      COALESCE(box_branches.branch_ids, ARRAY[]::varchar[]) AS branch_ids
      FROM donation_boxes box JOIN cities city USING(city_id)
      LEFT JOIN LATERAL (
        SELECT array_agg(DISTINCT assignment.branch_id) AS branch_ids
        FROM branch_box_assignments assignment
        WHERE assignment.box_id=box.box_id AND assignment.city_id=box.city_id
      ) box_branches ON TRUE
      WHERE ${boxScope} ORDER BY box.box_id`,personParams)),
    retryDatabaseLookup(()=>pool.query(`SELECT task.task_id,task.rider_id,person.full_name AS rider_name,task.task_status,
      TO_CHAR(task.task_date,'YYYY-MM-DD') AS task_date,task.box_id,box.city_id,task.task_type,
      task.workflow_stage,task.completion_time,
      TO_CHAR(task.completed_at AT TIME ZONE 'Asia/Karachi','YYYY-MM-DD HH24:MI') AS completed_at,
      task.notes,submitted_collection.collection_id,submitted_collection.collection_amount_pkr::float8 AS collected_amount_pkr,
      submitted_collection.collection_status
      FROM rider_tasks task JOIN riders rider USING(rider_id) JOIN team_members person ON person.team_id=rider.team_id
      ${personJoin} JOIN donation_boxes box ON box.box_id=task.box_id
      LEFT JOIN LATERAL (
        SELECT submission.collection_id FROM (
          SELECT event.value->>'collection_id' AS collection_id,(event.value->>'at')::timestamptz AS submitted_at
          FROM jsonb_array_elements(COALESCE(task.workflow_events,'[]'::jsonb)) event(value)
          WHERE event.value->>'event'='collection_submitted'
          UNION ALL
          SELECT audit.entity_id AS collection_id,audit.occurred_at AS submitted_at
          FROM activity_audit_log audit
          WHERE audit.entity_type='collection' AND audit.after_data->>'taskId'=task.task_id
        ) submission ORDER BY submission.submitted_at DESC NULLS LAST LIMIT 1
      ) task_submission ON TRUE
      LEFT JOIN collections submitted_collection ON submitted_collection.collection_id=task_submission.collection_id
      WHERE ${personScope} AND (${session.role==='rider'||session.role==='super_admin'?'TRUE':'box.city_id=$1'})
      ORDER BY task.task_date DESC,task.task_id`,personParams)),
  ]);
  return {month,currentMonth,profiles:profiles.rows as DataRecord[],history:history.rows as DataRecord[],boxes:boxes.rows as DataRecord[],tasks:tasks.rows as DataRecord[]};
}
