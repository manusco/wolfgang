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
        <div className="flex flex-col gap-2 w-full">
            {label && (
                <label htmlFor={props.id ?? inputId} className="text-sm font-medium text-slate-200">
                    {label}
                </label>
            )}
            <input id={inputId}
                className={cn(
                    'bg-midnight-blue/50 border border-white/10 rounded-lg px-4 py-3 text-white placeholder:text-slate-400',
                    'focus:outline-none focus:border-amber-300 focus:ring-1 focus:ring-amber-300',
                    'transition-all duration-200',
                    className
                )}
                {...props}
            />
        </div>
    );
}
