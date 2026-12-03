import type { AppRole } from './session';

<<<<<<< HEAD
export const creatableRoles: Record<AppRole, readonly ('admin' | 'city_manager' | 'inquiry_officer' | 'rider')[]> = {
  super_admin: ['admin'], admin: ['city_manager', 'inquiry_officer', 'rider'], city_manager: ['rider'], inquiry_officer: ['city_manager', 'rider'], rider: [],
};
export const deletableRoles: Record<AppRole, readonly ('admin' | 'city_manager' | 'inquiry_officer' | 'rider')[]> = {
=======
export const creatableRoles: Record<AppRole, readonly ('admin' | 'city_manager' | 'inquiry_officer' | 'rider' | 'collection_officer' | 'installation_officer')[]> = {
  super_admin: ['admin'], admin: ['city_manager', 'inquiry_officer', 'rider'], city_manager: ['rider'], inquiry_officer: ['city_manager', 'rider'], rider: [],
};
export const deletableRoles: Record<AppRole, readonly ('admin' | 'city_manager' | 'inquiry_officer' | 'rider' | 'collection_officer' | 'installation_officer')[]> = {
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  super_admin: ['admin', 'city_manager', 'inquiry_officer', 'rider'], admin: ['city_manager', 'inquiry_officer', 'rider'], city_manager: ['rider'], inquiry_officer: [], rider: [],
};
export const editableRoles = deletableRoles;
export function canOperate(role: AppRole) { return role === 'admin' || role === 'city_manager'; }
export function canRegisterBox(role: AppRole) { return role === 'admin'; }
export function canImportReports(role: AppRole) { return role === 'admin' || role === 'city_manager'; }
