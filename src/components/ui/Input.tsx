import { InputHTMLAttributes, useId } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
    label?: string;
}

export function Input({ className, label, ...props }: InputProps) {
    const inputId = useId();
    return (
        <div className="flex flex-col gap-2 w-full min-w-0">
            {label && (
                <label htmlFor={props.id ?? inputId} className="text-sm font-medium text-slate-200">
                    {label}
                </label>
            )}
            <input id={inputId}
                className={cn(
                    'min-w-0 w-full bg-slate-950/60 border border-white/25 rounded-xl px-4 py-3 text-white placeholder:text-slate-400',
                    'focus:outline-none focus:border-amber-300 focus:ring-1 focus:ring-amber-300',
                    'transition-colors duration-150',
                    className
                )}
                {...props}
            />
        </div>
    );
}
