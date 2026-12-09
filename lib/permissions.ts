import type { AppRole } from './session';

export const creatableRoles: Record<AppRole, readonly ('admin' | 'city_manager' | 'inquiry_officer' | 'rider')[]> = {
  super_admin: ['admin'], admin: ['city_manager', 'inquiry_officer', 'rider'], city_manager: ['city_manager', 'inquiry_officer'], inquiry_officer: ['city_manager'], rider: [],
};
export const deletableRoles: Record<AppRole, readonly ('admin' | 'city_manager' | 'inquiry_officer' | 'rider')[]> = {
  super_admin: ['admin', 'city_manager', 'inquiry_officer', 'rider'], admin: ['city_manager', 'inquiry_officer', 'rider'], city_manager: ['city_manager', 'inquiry_officer', 'rider'], inquiry_officer: [], rider: [],
};
export const editableRoles = deletableRoles;
export function canOperate(role: AppRole) { return role === 'admin' || role === 'city_manager'; }
export function canRegisterBox(role: AppRole) { return role === 'admin'; }
export function canImportReports(role: AppRole) { return role === 'admin' || role === 'city_manager'; }
