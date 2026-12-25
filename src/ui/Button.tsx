import React from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'quiet';

const VARIANTS: Record<Variant, string> = {
    primary: 'bg-accent text-white enabled:hover:bg-accent-600 disabled:bg-line disabled:text-ink-muted',
    secondary: 'bg-surface border border-line text-ink enabled:hover:bg-surface-sunken disabled:text-ink-muted',
    // For whatever cannot be undone.
    danger: 'bg-surface border border-line text-danger enabled:hover:bg-danger-soft disabled:text-ink-muted',
    quiet: 'text-ink-muted enabled:hover:text-ink enabled:hover:bg-surface-sunken disabled:opacity-50',
};

const SIZES = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-sm' };

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: Variant;
    size?: keyof typeof SIZES;
}

// Every button of the app. Use className for its place in the layout only.
const Button: React.FC<ButtonProps> = ({ variant = 'secondary', size = 'md', className = '', ...props }) => (
    <button
        type="button"
        className={`rounded font-medium transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
        {...props}
    />
);

export default Button;
