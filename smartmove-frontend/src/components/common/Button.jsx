import { Link } from 'react-router-dom';

const BASE_CLASSES =
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary-500/25 disabled:pointer-events-none disabled:opacity-60';

const VARIANTS = {
  primary: 'bg-secondary-500 text-white shadow-sm hover:bg-secondary-600 active:bg-secondary-700',
  secondary: 'bg-primary-900 text-white shadow-sm hover:bg-primary-800 active:bg-primary-950',
  accent: 'bg-secondary-500 text-white shadow-sm hover:bg-secondary-600 active:bg-secondary-700',
  outline:
    'border border-primary-200 bg-white text-primary-900 hover:border-secondary-300 hover:bg-secondary-50',
  ghost: 'text-primary-700 hover:bg-primary-50 hover:text-primary-900',
  white: 'bg-white text-primary-900 shadow-sm hover:bg-primary-50',
  navy: 'bg-primary-900 text-white shadow-sm hover:bg-primary-800 active:bg-primary-950',
};

const SIZES = {
  sm: 'h-9 px-3.5 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-base',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  to,
  href,
  className = '',
  type = 'button',
  ...props
}) {
  const classes = `${BASE_CLASSES} ${VARIANTS[variant] ?? VARIANTS.primary} ${SIZES[size] ?? SIZES.md} ${className}`;

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    );
  }

  if (href) {
    return (
      <a href={href} className={classes} {...props}>
        {children}
      </a>
    );
  }

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}
