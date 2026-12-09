const VARIANTS = {
  info: 'bg-secondary-50 text-secondary-700 ring-secondary-100',
  sample: 'bg-amber-50 text-amber-700 ring-amber-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  neutral: 'bg-primary-50 text-primary-600 ring-primary-100',
  accent: 'bg-accent-50 text-accent-700 ring-accent-100',
};

export default function Badge({ children, variant = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ring-1 ring-inset ${
        VARIANTS[variant] ?? VARIANTS.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}
