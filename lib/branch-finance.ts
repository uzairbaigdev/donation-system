import "server-only";

import { getDatabasePool } from "@/lib/db";

export type BranchFinanceOption = {
  branch_id: string;
  branch_name: string;
  branch_status: "active" | "inactive";
  city_id: string;
  city_name: string;
};

export type BranchFinanceDetails = BranchFinanceOption & {
  verified_collection_pkr: string;
  verified_collection_count: number;
  unverified_collection_pkr: string;
  unverified_collection_count: number;
  latest_collection_date: string | null;
  box_count: number;
  active_box_count: number;
  active_city_rider_count: number;
  operating_cost_pkr: string | null;
  operating_cost_count: number;
  net_contribution_pkr: string | null;
  cost_categories: { category: string; amount_pkr: string; records: number }[];
};

export async function listBranchFinanceOptions(): Promise<BranchFinanceOption[]> {
  const result = await getDatabasePool().query<BranchFinanceOption>(`
    SELECT branch.branch_id, branch.branch_name, branch.status AS branch_status,
      branch.city_id, city.city_name
    FROM branches branch
    JOIN cities city ON city.city_id = branch.city_id
    ORDER BY city.city_name, branch.branch_name
  `);
  return result.rows;
}

export async function listBranchFinanceMonths(branchId: string): Promise<string[]> {
  const result = await getDatabasePool().query<{ month: string }>(`
    SELECT month FROM (
      SELECT TO_CHAR(collection.collection_date, 'YYYY-MM') AS month
      FROM collections collection
      JOIN branch_box_assignments assignment ON assignment.box_id = collection.box_id
        AND assignment.city_id = collection.city_id
<<<<<<< HEAD
      JOIN donation_boxes box ON box.box_id = collection.box_id AND box.city_id = collection.city_id
      WHERE assignment.branch_id = $1 AND collection.collection_status <> 'Voided'
        AND collection.is_demo_record = FALSE AND box.is_demo_record = FALSE
=======
      WHERE assignment.branch_id = $1 AND collection.collection_status <> 'Voided'
        AND collection.is_demo_record = FALSE
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
      UNION
      SELECT month FROM branch_operational_costs WHERE branch_id = $1
    ) periods
    ORDER BY month DESC
  `, [branchId]);
  return result.rows.map(row => row.month);
}

export async function getBranchFinanceDetails(branchId: string, month: string): Promise<BranchFinanceDetails | null> {
  const result = await getDatabasePool().query<BranchFinanceDetails>(`
    SELECT branch.branch_id, branch.branch_name, branch.status AS branch_status,
      branch.city_id, city.city_name,
      COALESCE(revenue.verified_collection_pkr, 0)::text AS verified_collection_pkr,
      COALESCE(revenue.verified_collection_count, 0)::int AS verified_collection_count,
      COALESCE(revenue.unverified_collection_pkr, 0)::text AS unverified_collection_pkr,
      COALESCE(revenue.unverified_collection_count, 0)::int AS unverified_collection_count,
      revenue.latest_collection_date,
      COALESCE(boxes.box_count, 0)::int AS box_count,
      COALESCE(boxes.active_box_count, 0)::int AS active_box_count,
      COALESCE(riders.active_city_rider_count, 0)::int AS active_city_rider_count,
      costs.operating_cost_pkr::text AS operating_cost_pkr,
      COALESCE(costs.operating_cost_count, 0)::int AS operating_cost_count,
      CASE WHEN COALESCE(costs.operating_cost_count, 0) > 0
        THEN (COALESCE(revenue.verified_collection_pkr, 0) - costs.operating_cost_pkr)::text
        ELSE NULL END AS net_contribution_pkr,
      COALESCE(costs.cost_categories, '[]'::jsonb) AS cost_categories
    FROM branches branch
    JOIN cities city ON city.city_id = branch.city_id
    LEFT JOIN LATERAL (
      SELECT
        SUM(collection.collection_amount_pkr) FILTER (WHERE collection.collection_status = 'Verified') AS verified_collection_pkr,
        COUNT(collection.collection_id) FILTER (WHERE collection.collection_status = 'Verified')::int AS verified_collection_count,
        SUM(collection.collection_amount_pkr) FILTER (WHERE collection.collection_status NOT IN ('Verified', 'Voided')) AS unverified_collection_pkr,
        COUNT(collection.collection_id) FILTER (WHERE collection.collection_status NOT IN ('Verified', 'Voided'))::int AS unverified_collection_count,
        TO_CHAR(MAX(collection.collection_date), 'YYYY-MM-DD') AS latest_collection_date
      FROM branch_box_assignments assignment
      JOIN collections collection ON collection.box_id = assignment.box_id
        AND collection.city_id = assignment.city_id
<<<<<<< HEAD
      JOIN donation_boxes box ON box.box_id = collection.box_id AND box.city_id = collection.city_id
      WHERE assignment.branch_id = branch.branch_id AND assignment.city_id = branch.city_id
        AND collection.is_demo_record = FALSE AND box.is_demo_record = FALSE
=======
      WHERE assignment.branch_id = branch.branch_id AND assignment.city_id = branch.city_id
        AND collection.is_demo_record = FALSE
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
        AND ($2::text = 'all' OR TO_CHAR(collection.collection_date, 'YYYY-MM') = $2)
    ) revenue ON TRUE
    LEFT JOIN LATERAL (
      SELECT COUNT(box.box_id)::int AS box_count,
        COUNT(box.box_id) FILTER (WHERE box.box_status = 'Active')::int AS active_box_count
      FROM branch_box_assignments assignment
      JOIN donation_boxes box ON box.box_id = assignment.box_id
        AND box.city_id = assignment.city_id AND box.is_demo_record = FALSE
      WHERE assignment.branch_id = branch.branch_id AND assignment.city_id = branch.city_id
    ) boxes ON TRUE
    LEFT JOIN LATERAL (
      SELECT COUNT(DISTINCT account.team_id)::int AS active_city_rider_count
      FROM team_members account
      JOIN roles role ON role.role_id = account.role_id AND role.role_key = 'rider'
      JOIN riders rider ON rider.team_id = account.team_id AND rider.employment_status = 'Active'
      WHERE account.city_id = branch.city_id AND account.identity_type = 'login_account'
        AND account.account_status = 'active' AND account.deleted_at IS NULL
    ) riders ON TRUE
    LEFT JOIN LATERAL (
      SELECT
        (SELECT SUM(cost.cost_amount_pkr)
         FROM branch_operational_costs cost
         WHERE cost.branch_id = branch.branch_id AND cost.city_id = branch.city_id
           AND ($2::text = 'all' OR cost.month = $2)) AS operating_cost_pkr,
        (SELECT COUNT(*)::int
         FROM branch_operational_costs cost
         WHERE cost.branch_id = branch.branch_id AND cost.city_id = branch.city_id
           AND ($2::text = 'all' OR cost.month = $2)) AS operating_cost_count,
        (SELECT jsonb_agg(jsonb_build_object(
           'category', category.cost_category,
           'amount_pkr', category.amount_pkr::text,
           'records', category.records
         ) ORDER BY category.cost_category)
         FROM (
           SELECT cost_item.cost_category,
             SUM(cost_item.cost_amount_pkr) AS amount_pkr,
             COUNT(*)::int AS records
           FROM branch_operational_costs cost_item
           WHERE cost_item.branch_id = branch.branch_id AND cost_item.city_id = branch.city_id
             AND ($2::text = 'all' OR cost_item.month = $2)
           GROUP BY cost_item.cost_category
         ) category) AS cost_categories
    ) costs ON TRUE
    WHERE branch.branch_id = $1
    LIMIT 1
  `, [branchId, month]);
  return result.rows[0] ?? null;
}
