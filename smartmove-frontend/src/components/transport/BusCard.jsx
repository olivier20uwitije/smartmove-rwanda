import { BUS_IMAGES } from '../../utils/busImages';

export default function BusCard({ bus }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-card">
      <div className="relative h-44 bg-slate-200">
        <img src={BUS_IMAGES.fleet.src} alt={`${bus?.model || 'Bus'} ${bus?.plateNumber || ''}`.trim() || BUS_IMAGES.fleet.alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#172337]/45 to-transparent" />
        <div className="absolute bottom-3 left-3 rounded-lg bg-white/92 px-2.5 py-1 text-xs font-bold text-[#172337]">{bus?.plateNumber || 'Bus'}</div>
      </div>
      <div className="p-4">
        <h3 className="text-base font-bold text-primary-900">{bus?.model || 'Transport bus'}</h3>
        <p className="mt-1 text-sm text-primary-500">{bus?.companyName || 'SmartMove operator'} · {bus?.capacity || '—'} seats</p>
      </div>
    </article>
  );
}
