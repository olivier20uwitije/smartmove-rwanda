import { useEffect, useState } from 'react';
import useAuth from '../../hooks/useAuth';
import * as routeService from '../../services/route.service';
import { formatDuration } from '../../utils/format';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import ErrorMessage from '../../components/common/ErrorMessage';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Modal from '../../components/common/Modal';
import '../../styles/pages/company-routes.css';

const EMPTY = { originCity:'', destinationCity:'', distanceKm:'', estimatedDurationMinutes:'', isActive:true };

export default function CompanyRoutes() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('routes.manage');
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true); setError('');
    try { setRoutes(await routeService.listRoutes()); }
    catch (e) { setError(e.message); setRoutes([]); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  function startCreate(){ setEditing(null); setForm(EMPTY); setOpen(true); }
  function startEdit(r){ setEditing(r); setForm({ originCity:r.originCity, destinationCity:r.destinationCity, distanceKm:r.distanceKm??'', estimatedDurationMinutes:r.estimatedDurationMinutes??'', isActive:r.isActive }); setOpen(true); }

  async function save(){
    setSaving(true); setError('');
    try {
      const payload = {
        originCity: form.originCity.trim(),
        destinationCity: form.destinationCity.trim(),
        distanceKm: Number(form.distanceKm || 0),
        estimatedDurationMinutes: Number(form.estimatedDurationMinutes || 0),
        isActive: Boolean(form.isActive),
      };
      if (editing) await routeService.updateRoute(editing.id, payload);
      else await routeService.createRoute(payload);
      setNotice(editing ? 'Route updated.' : 'Route created.');
      setOpen(false); await load();
    } catch(e) { setError(e.message); }
    finally { setSaving(false); }
  }

  async function remove(route){
    if (!window.confirm(`Delete route ${route.originCity} to ${route.destinationCity}?`)) return;
    try { await routeService.deleteRoute(route.id); setNotice('Route deleted.'); await load(); }
    catch(e){ setError(e.message); }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">Routes</h1>
          <p className="mt-1 text-sm text-primary-500">Create and manage the routes your company serves. A route must exist before you can schedule trips.</p>
        </div>
        {canManage && <Button onClick={startCreate}>Add route</Button>}
      </div>
      {notice && <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
      {error && <ErrorMessage message={error} onRetry={load} />}
      {loading ? <LoadingSpinner label="Loading routes..." /> : (
        <div className="overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-card">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-surface-muted text-left text-xs font-bold uppercase tracking-wide text-primary-500">
                <tr><th className="px-4 py-3">Route</th><th className="px-4 py-3">Distance</th><th className="px-4 py-3">Duration</th><th className="px-4 py-3">Schedules</th><th className="px-4 py-3">Status</th>{canManage && <th className="px-4 py-3">Actions</th>}</tr>
              </thead>
              <tbody className="divide-y divide-primary-100">
                {routes.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-semibold text-primary-900">{r.originCity} → {r.destinationCity}</td>
                    <td className="px-4 py-3 text-primary-600">{r.distanceKm ? `${r.distanceKm} km` : '—'}</td>
                    <td className="px-4 py-3 text-primary-600">{r.estimatedDurationMinutes ? formatDuration(r.estimatedDurationMinutes) : '—'}</td>
                    <td className="px-4 py-3 text-primary-600">{r.schedulesCount ?? 0}</td>
                    <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${r.isActive ? 'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-600'}`}>{r.isActive ? 'Active' : 'Inactive'}</span></td>
                    {canManage && <td className="px-4 py-3"><div className="flex gap-2"><Button size="sm" variant="outline" onClick={()=>startEdit(r)}>Edit</Button><Button size="sm" variant="ghost" onClick={()=>remove(r)}>Delete</Button></div></td>}
                  </tr>
                ))}
                {routes.length === 0 && <tr><td colSpan={canManage?6:5} className="px-4 py-10 text-center text-primary-500">No routes yet. Add your first route before scheduling trips.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={open} onClose={()=>setOpen(false)} title={editing ? 'Edit route' : 'Add route'} description="Routes define where your company operates." footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setOpen(false)}>Cancel</Button><Button onClick={save} disabled={saving}>{saving?'Saving...':'Save route'}</Button></div>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Origin city" value={form.originCity} onChange={(e)=>setForm({...form,originCity:e.target.value})} required />
          <Input label="Destination city" value={form.destinationCity} onChange={(e)=>setForm({...form,destinationCity:e.target.value})} required />
          <Input label="Distance (km)" type="number" min="0" value={form.distanceKm} onChange={(e)=>setForm({...form,distanceKm:e.target.value})} />
          <Input label="Estimated duration (minutes)" type="number" min="0" value={form.estimatedDurationMinutes} onChange={(e)=>setForm({...form,estimatedDurationMinutes:e.target.value})} />
          <label className="flex items-center gap-2 text-sm font-semibold text-primary-800 sm:col-span-2"><input type="checkbox" checked={form.isActive} onChange={(e)=>setForm({...form,isActive:e.target.checked})} /> Route is active</label>
        </div>
      </Modal>
    </div>
  );
}
