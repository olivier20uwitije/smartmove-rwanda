export default function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'center',
  className = '',
}) {
  const alignment = align === 'left' ? 'text-left items-start' : 'text-center items-center';

  return (
    <div className={`flex flex-col ${alignment} ${className}`}>
      {eyebrow && (
        <span className="mb-3 inline-flex items-center rounded-full bg-secondary-50 px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-secondary-700 ring-1 ring-inset ring-secondary-100">
          {eyebrow}
        </span>
      )}
      <h2 className="font-display text-2xl font-extrabold tracking-tight text-primary-900 sm:text-3xl lg:text-4xl">
        {title}
      </h2>
      {description && (
        <p
          className={`mt-3 max-w-2xl text-sm leading-6 text-primary-500 sm:text-base ${
            align === 'center' ? 'mx-auto' : ''
          }`}
        >
          {description}
        </p>
      )}
    </div>
  );
}
