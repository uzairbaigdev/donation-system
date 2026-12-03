import "server-only";

import { getDatabasePool } from "@/lib/db";
import { findPakistanCityDemoLocation } from "@/lib/pakistan-city-demo-locations";

export type InquiryRouteArea = { area_id: string; area_name: string; city_name?: string };
export type InquiryRouteBranch = { branch_id: string; branch_name: string };
<<<<<<< HEAD
export type InquiryRouteRider = { rider_id: string; rider_name: string };
=======
export type InquiryRouteRider = { rider_id: string; rider_name: string; officer_type: string };
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
export type InquiryRouteBox = {
  box_id: string;
  area_id: string;
  area_name: string;
  branch_id: string;
  branch_name: string;
  latitude: number | null;
  longitude: number | null;
  location_description: string;
};
export type InquiryRouteDemoAnchor = { latitude: number; longitude: number; location_description: string; is_approximate?: boolean };
export type InquiryPlannedRoute = {
  route_id: string;
  area_name: string;
  branch_name: string;
  rider_name: string;
  route_date: string;
  route_notes: string | null;
  box_ids: string[];
  stop_count: number;
  completed_count: number;
};

export async function listInquiryRouteAreas(teamId: string, cityId: string) {
  const result = await getDatabasePool().query<InquiryRouteArea>(`
    SELECT area.area_id, area.area_name, city.city_name
    FROM inquiry_area_assignments assignment
    JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
    JOIN cities city ON city.city_id = area.city_id
    WHERE assignment.team_id = $1 AND assignment.city_id = $2 AND area.status = 'active'
    ORDER BY area.area_name
  `, [teamId, cityId]);
  return result.rows;
}

export async function getInquiryRouteOptions(teamId: string, cityId: string, areaId: string, branchId: string | null) {
  const pool = getDatabasePool();
  const areaResult = await pool.query<InquiryRouteArea>(`
    SELECT area.area_id, area.area_name, city.city_name
    FROM inquiry_area_assignments assignment
    JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
    JOIN cities city ON city.city_id = area.city_id
    WHERE assignment.team_id = $1 AND assignment.city_id = $2
      AND assignment.area_id = $3 AND area.status = 'active'
  `, [teamId, cityId, areaId]);
  const area = areaResult.rows[0];
  if (!area) return null;

  const [branchesResult, anchorsResult] = await Promise.all([pool.query<InquiryRouteBranch>(`
    SELECT branch.branch_id, branch.branch_name
    FROM branches branch
    WHERE branch.city_id = $2 AND branch.status = 'active'
      AND EXISTS (
        SELECT 1 FROM inquiry_area_assignments assignment
        JOIN managed_areas assigned_area ON assigned_area.area_id = assignment.area_id
          AND assigned_area.city_id = assignment.city_id
        WHERE assignment.team_id = $1 AND assignment.city_id = $2
          AND assignment.area_id = $3 AND assigned_area.status = 'active'
          AND (assigned_area.branch_id = branch.branch_id OR EXISTS (
            SELECT 1 FROM area_branch_assignments area_branch
            WHERE area_branch.area_id = assigned_area.area_id
              AND area_branch.city_id = assigned_area.city_id
              AND area_branch.branch_id = branch.branch_id
          ))
      )
    ORDER BY branch.branch_name
  `, [teamId, cityId, areaId]), pool.query<InquiryRouteDemoAnchor>(`
    SELECT DISTINCT box.latitude::float8 AS latitude, box.longitude::float8 AS longitude,
      box.location_description
    FROM inquiry_area_assignments assignment
    JOIN managed_areas assigned_area ON assigned_area.area_id = assignment.area_id
      AND assigned_area.city_id = assignment.city_id AND assigned_area.status = 'active'
    JOIN donation_boxes box ON box.city_id = assigned_area.city_id
      AND LOWER(TRIM(box.area)) = LOWER(TRIM(assigned_area.area_name))
      AND box.box_status = 'Active' AND box.latitude IS NOT NULL AND box.longitude IS NOT NULL
    WHERE assignment.team_id = $1 AND assignment.city_id = $2 AND assignment.area_id = $3
    ORDER BY box.location_description
    LIMIT 100
  `, [teamId, cityId, areaId])]);
  const branches = branchesResult.rows;
  let demoAnchors = anchorsResult.rows;
  if (!demoAnchors.length) {
    const referenceAnchor = await pool.query<InquiryRouteDemoAnchor>(`
      SELECT COALESCE(area_reference.coordinates->>'lat', city_reference.coordinates->>'lat')::float8 AS latitude,
        COALESCE(area_reference.coordinates->>'lng', city_reference.coordinates->>'lng')::float8 AS longitude,
        CASE WHEN area_reference.area_slug IS NOT NULL THEN area.area_name || ' reference location'
          ELSE city.city_name || ' approximate center' END AS location_description,
        area_reference.area_slug IS NULL AS is_approximate
      FROM inquiry_area_assignments assignment
      JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
        AND area.status = 'active'
      JOIN cities city ON city.city_id = area.city_id
      LEFT JOIN location_reference_areas area_reference ON area_reference.area_slug = area.reference_area_slug
        AND area_reference.city_id = area.city_id
      LEFT JOIN location_reference_cities city_reference ON city_reference.city_id = area.city_id
      WHERE assignment.team_id = $1 AND assignment.city_id = $2 AND assignment.area_id = $3
        AND COALESCE(area_reference.coordinates->>'lat', city_reference.coordinates->>'lat') IS NOT NULL
        AND COALESCE(area_reference.coordinates->>'lng', city_reference.coordinates->>'lng') IS NOT NULL
      LIMIT 1
    `, [teamId, cityId, areaId]);
    demoAnchors = referenceAnchor.rows;
  }
  if (!demoAnchors.length && area.city_name) {
    const cityLocation = findPakistanCityDemoLocation(area.city_name);
    if (cityLocation) {
      demoAnchors = [{
        ...cityLocation,
        location_description: `${area.city_name} approximate center`,
        is_approximate: true,
      }];
    }
  }
  if (!branchId) return { area, branches, riders: [] as InquiryRouteRider[], boxes: [] as InquiryRouteBox[], demoAnchors };
  if (!branches.some(branch => branch.branch_id === branchId)) return null;

  const [ridersResult, boxesResult] = await Promise.all([
    pool.query<InquiryRouteRider>(`
<<<<<<< HEAD
      SELECT DISTINCT rider.rider_id, account.full_name AS rider_name
=======
      SELECT DISTINCT rider.rider_id, account.full_name AS rider_name, rider.officer_type
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
      FROM team_members account
      JOIN roles role ON role.role_id = account.role_id AND role.role_key = 'rider'
      JOIN riders rider ON rider.team_id = account.team_id AND rider.employment_status = 'Active'
      WHERE account.city_id = $1 AND account.identity_type = 'login_account'
        AND account.account_status = 'active' AND account.deleted_at IS NULL
      ORDER BY account.full_name
    `, [cityId]),
    pool.query<InquiryRouteBox>(`
      SELECT box.box_id, area.area_id, area.area_name, branch.branch_id, branch.branch_name,
        box.latitude::float8 AS latitude, box.longitude::float8 AS longitude,
        box.location_description
      FROM inquiry_area_assignments assignment
      JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
        AND area.status = 'active'
      JOIN donation_boxes box ON box.city_id = area.city_id
        AND LOWER(TRIM(box.area)) = LOWER(TRIM(area.area_name)) AND box.box_status = 'Active'
      JOIN branch_box_assignments box_branch ON box_branch.box_id = box.box_id
        AND box_branch.city_id = box.city_id AND box_branch.branch_id = $4
      JOIN branches branch ON branch.branch_id = box_branch.branch_id
        AND branch.city_id = box_branch.city_id AND branch.status = 'active'
      WHERE assignment.team_id = $1 AND assignment.city_id = $2
        AND assignment.area_id = $3 AND branch.branch_id = $4
        AND (area.branch_id = branch.branch_id OR EXISTS (
          SELECT 1 FROM area_branch_assignments area_branch
          WHERE area_branch.area_id = area.area_id AND area_branch.city_id = area.city_id
            AND area_branch.branch_id = branch.branch_id
        ))
      ORDER BY box.box_id
    `, [teamId, cityId, areaId, branchId]),
  ]);
  return { area, branches, riders: ridersResult.rows, boxes: boxesResult.rows, demoAnchors };
}

export async function listInquiryPlannedRoutes(teamId: string, cityId: string) {
  const result = await getDatabasePool().query<InquiryPlannedRoute>(`
    SELECT route.route_id, area.area_name, COALESCE(branch.branch_name, 'Branch unavailable') AS branch_name,
      account.full_name AS rider_name,
      TO_CHAR(route.route_date, 'YYYY-MM-DD') AS route_date, route.route_notes,
      route.box_ids, jsonb_array_length(route.box_ids)::int AS stop_count,
      COUNT(task.task_id) FILTER (WHERE task.task_status = 'Completed')::int AS completed_count
    FROM rider_routes route
    JOIN managed_areas area ON area.area_id = route.area_id AND area.city_id = route.city_id
    JOIN riders rider ON rider.rider_id = route.rider_id
    JOIN team_members account ON account.team_id = rider.team_id
    LEFT JOIN branches branch ON branch.city_id = route.city_id AND branch.branch_id = route.branch_id
    LEFT JOIN rider_tasks task ON task.route_id = route.route_id
    WHERE route.planned_by_team_id = $1 AND route.city_id = $2
    GROUP BY route.route_id, area.area_name, branch.branch_name, account.full_name
    ORDER BY route.route_date DESC, route.created_at DESC
    LIMIT 50
  `, [teamId, cityId]);
  return result.rows;
}
