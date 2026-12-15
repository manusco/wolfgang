import { HTMLAttributes, ReactNode } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface CardProps extends HTMLAttributes<HTMLDivElement> {
    children: ReactNode;
}

export function Card({ className, children, ...props }: CardProps) {
    return (
        <div
            className={cn(
                'bg-[#101d30]/95 border border-slate-400/25 rounded-2xl p-5',
                'shadow-xl shadow-black/25',
                className
            )}
            {...props}
        >
            {children}
        </div>
    );
}
