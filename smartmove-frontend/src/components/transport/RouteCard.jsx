import { getBusImage } from '../../utils/busImages';

export default function RouteCard({ route }) {
  const image = getBusImage('road');
  return (
    <article className="overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-card">
      <div className="relative h-40 bg-slate-200">
        <img src={image.src} alt={image.alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      </div>
      <div className="p-4">
        <h3 className="text-base font-bold text-primary-900">{route?.origin || route?.from} → {route?.destination || route?.to}</h3>
        <p className="mt-1 text-sm text-primary-500">{route?.companyName || route?.company?.name || 'Available route'}</p>
      </div>
    </article>
  );
}
