import { ButtonHTMLAttributes, ReactNode } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
    size?: 'sm' | 'md' | 'lg';
    children: ReactNode;
}

export function Button({
    className,
    variant = 'primary',
    size = 'md',
    children,
    ...props
}: ButtonProps) {
    const variants = {
        primary: 'bg-amber-300 text-slate-950 hover:bg-amber-200 shadow-md shadow-black/20',
        secondary: 'bg-slate-800 border border-slate-500/60 text-slate-50 hover:bg-slate-700',
        danger: 'bg-red-900/50 text-red-200 border border-red-500/20 hover:bg-red-900/70',
        ghost: 'bg-transparent text-slate-300 hover:text-white hover:bg-white/5',
    };

    const sizes = {
        sm: 'px-3 py-1.5 text-sm',
        md: 'px-6 py-3 text-base',
        lg: 'px-8 py-4 text-lg font-bold',
    };

    return (
        <button
            className={cn(
                'rounded-xl transition duration-150 active:scale-[.98] disabled:opacity-50 disabled:cursor-not-allowed',
                'min-h-11 font-sans font-semibold',
                variants[variant],
                sizes[size],
                className
            )}
            {...props}
        >
            {children}
        </button>
    );
}
