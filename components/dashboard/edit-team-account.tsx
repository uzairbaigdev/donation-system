'use client';

import { useState, type FormEvent } from 'react';
import type { TeamAccount, TeamAreaOption, TeamBranchOption } from '@/lib/admin-accounts';
import { fetchResponse } from '@/lib/client-request';

export default function EditTeamAccount({ account, branches = [], areas = [], allowRiderAssignment = false, onClose, onSaved }: {
  account: TeamAccount;
  branches?: TeamBranchOption[];
  areas?: TeamAreaOption[];
  allowRiderAssignment?: boolean;
  onClose: () => void;
  onSaved: (account: TeamAccount) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [riderBranchId, setRiderBranchId] = useState(account.branchId || '');
  const [riderAreaId, setRiderAreaId] = useState(account.assignedAreaIds?.[0] || '');
  const field = 'h-11 w-full rounded-xl border border-[#dce8dc] bg-white px-3 text-sm font-normal focus:border-[#276431] focus:outline-none focus:ring-2 focus:ring-[#61bb46]/20';

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const values = new FormData(event.currentTarget);
    setSaving(true);
    setError('');
    try {
      const response = await fetchResponse('/api/team-accounts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: account.id, ...Object.fromEntries(values), ...(allowRiderAssignment && isRider ? { riderBranchId, riderAreaId } : {}) }),
      });
      const result = await response.json();
      if (!response.ok || !result.account) throw new Error(result.error || 'Could not save account changes.');
      onSaved(result.account);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save account changes.');
    } finally {
      setSaving(false);
    }
  }

  const isRider = account.role === 'Rider';
  return <div className="fixed inset-0 z-50 grid place-items-center bg-[#142019]/55 p-4" onKeyDown={event => { if (event.key === 'Escape' && !saving) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="edit-team-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
      <h2 id="edit-team-title" className="text-xl font-bold text-[#203526]">Edit team account</h2>
      <p className="mt-1 text-sm text-[#718073]">{account.role} · {account.cityName || 'No assigned city'}</p>
      <form onSubmit={save} className="mt-5 grid gap-4">
        <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">Full name<input autoFocus name="name" defaultValue={account.name} minLength={2} maxLength={120} required className={field} /></label>
          <label className="grid gap-1.5 text-sm font-semibold">Email<input name="email" type="email" defaultValue={account.email} maxLength={254} required className={field} /></label>
          <label className="grid gap-1.5 text-sm font-semibold">Phone<input name="phone" type="tel" defaultValue={account.phone || ''} minLength={7} maxLength={32} required className={field} /></label>
          <label className="grid gap-1.5 text-sm font-semibold">Login status<select name="accountStatus" defaultValue={account.accountStatus} className={field}><option value="active">Active</option><option value="inactive">Inactive</option><option value="suspended">Suspended</option></select></label>
          {isRider && <>
            <label className="grid gap-1.5 text-sm font-semibold">Employment status<select name="employmentStatus" defaultValue={account.employmentStatus || 'Active'} className={field}><option>Active</option><option>Inactive</option></select></label>
            {allowRiderAssignment ? <>
              <label className="grid gap-1.5 text-sm font-semibold">Assigned branch<select value={riderBranchId} onChange={event => {setRiderBranchId(event.target.value);setRiderAreaId('');}} required className={field}><option value="">Choose an active branch</option>{branches.filter(branch => branch.city_id === account.cityId).map(branch => <option key={branch.branch_id} value={branch.branch_id}>{branch.branch_name}</option>)}</select></label>
              <label className="grid gap-1.5 text-sm font-semibold">Assigned area<select value={riderAreaId} onChange={event => setRiderAreaId(event.target.value)} required disabled={!riderBranchId} className={field}><option value="">{riderBranchId ? 'Choose an active area' : 'Choose a branch first'}</option>{areas.filter(area => area.city_id === account.cityId && area.branch_ids.includes(riderBranchId)).map(area => <option key={area.area_id} value={area.area_id}>{area.area_name}</option>)}</select></label>
              <p className="rounded-xl bg-[#f2f8ef] p-3 text-sm font-normal text-[#536455] sm:col-span-2">A Rider can receive tasks only for this branch and area.</p>
            </> : <p className="rounded-xl bg-[#f2f8ef] p-3 text-sm font-normal text-[#536455] sm:col-span-2">Rider assignments can be changed by a City Manager.</p>}
          </>}
        </fieldset>
        {error && <p role="alert" className="rounded-xl bg-[#fbeceb] p-3 text-sm text-[#913a34]">{error}</p>}
        <div className="mt-2 flex justify-end gap-3"><button type="button" disabled={saving} onClick={onClose} className="rounded-xl border border-[#dce8dc] px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Cancel</button><button disabled={saving} className="rounded-xl bg-[#276431] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save changes'}</button></div>
      </form>
    </section>
  </div>;
}
