import { ArrowRight, Bus, Clock, MapPin, Route as RouteIcon } from 'lucide-react';
import Badge from '../common/Badge';
import Button from '../common/Button';
import { formatCurrency, formatDuration, getTodayISO } from '../../utils/format';
import { BUS_IMAGE_LIST } from '../../utils/busImages';

export default function RouteCard({ route }) {
  const tripsLink = `/trips?from=${encodeURIComponent(route.from)}&to=${encodeURIComponent(route.to)}&date=${getTodayISO()}&passengers=1`;
  const image = BUS_IMAGE_LIST[Math.abs(String(route.id || route.from || 'r').split('').reduce((a,c)=>a+c.charCodeAt(0),0)) % BUS_IMAGE_LIST.length];
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-[#ffd6b8] hover:shadow-lift">
      <div className="relative h-40 bg-slate-200">
        <img src={image.src} alt={image.alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#172337]/55 via-[#172337]/10 to-transparent" />
        <div className="absolute left-4 bottom-4 right-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-white font-display text-lg font-extrabold leading-tight">{route.from} <span className="text-[#ffb87a]">→</span> {route.to}</p>
            <p className="mt-1 text-xs text-white/80">{route.frequency || 'Regular departures'}</p>
          </div>
          {route.isSample ? <Badge variant="sample">Sample</Badge> : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-sm leading-6 text-primary-500">{route.description || 'Comfortable intercity connection with trusted operators.'}</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-surface-muted p-2.5 text-center">
            <RouteIcon className="mx-auto h-3.5 w-3.5 text-[#ff6a00]" aria-hidden="true" />
            <p className="mt-1 text-xs font-bold text-primary-900">{route.distanceKm} km</p>
            <p className="text-[10px] text-primary-400">Distance</p>
          </div>
          <div className="rounded-xl bg-surface-muted p-2.5 text-center">
            <Clock className="mx-auto h-3.5 w-3.5 text-[#ff6a00]" aria-hidden="true" />
            <p className="mt-1 text-xs font-bold text-primary-900">{formatDuration(route.durationMinutes)}</p>
            <p className="text-[10px] text-primary-400">Est. journey</p>
          </div>
          <div className="rounded-xl bg-surface-muted p-2.5 text-center">
            <Bus className="mx-auto h-3.5 w-3.5 text-[#ff6a00]" aria-hidden="true" />
            <p className="mt-1 text-xs font-bold text-primary-900">{(route.operators || []).length || 1}</p>
            <p className="text-[10px] text-primary-400">Operators</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {(route.operators || []).map((operator) => (
            <span key={operator} className="rounded-lg bg-primary-50 px-2 py-1 text-[11px] font-medium text-primary-600">{operator}</span>
          ))}
        </div>
        <div className="mt-auto flex items-end justify-between gap-3 border-t border-primary-100 pt-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-primary-400">Fare range</p>
            <p className="mt-0.5 text-sm font-extrabold text-primary-900">{formatCurrency(route.fareMin)} - {formatCurrency(route.fareMax)}</p>
          </div>
          <Button to={tripsLink} variant="outline" size="sm">View Trips <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></Button>
        </div>
      </div>
    </article>
  );
}
