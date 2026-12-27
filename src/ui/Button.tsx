import React from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'quiet' | 'quietDanger' | 'quietAccent';

const DISABLED = 'disabled:bg-surface-well disabled:text-ink-muted disabled:shadow-none';

const VARIANTS: Record<Variant, string> = {
    primary: `bg-accent text-white shadow-raised enabled:hover:bg-accent-600 ${DISABLED}`,
    secondary: `bg-surface text-ink shadow-raised enabled:hover:bg-surface-raised ${DISABLED}`,
    // To confirm what cannot be undone. The button that asks for it is a quiet one.
    danger: `bg-danger text-white shadow-raised enabled:hover:brightness-90 ${DISABLED}`,
    // For what is repeated in every row.
    quiet: 'text-ink-muted enabled:hover:bg-ink/5 enabled:hover:text-ink disabled:opacity-40',
    quietDanger: 'text-danger enabled:hover:bg-danger-soft disabled:opacity-40',
    quietAccent: 'text-accent-700 enabled:hover:bg-accent-100 disabled:opacity-40',
};

const SIZES = { sm: 'min-h-9 px-3 text-xs', md: 'min-h-11 px-4 text-sm', icon: 'min-h-11 w-11' };

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: Variant;
    size?: keyof typeof SIZES;
}

// Every button of the app. Use className for its place in the layout only.
const Button: React.FC<ButtonProps> = ({ variant = 'secondary', size = 'md', className = '', ...props }) => (
    <button
        type="button"
        className={`rounded font-semibold transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
        {...props}
    />
);

export default Button;
