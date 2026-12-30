import React from 'react';

interface KeyCapProps {
  children: React.ReactNode;
  className?: string;
}

export function KeyCap({ children, className = '' }: KeyCapProps) {
  return (
    <kbd
      className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-[5px] font-mono text-[11px] font-medium leading-none tracking-tight whitespace-nowrap shrink-0 bg-slate-100 text-slate-600 border border-slate-300/80 dark:bg-slate-800/90 dark:text-slate-300 dark:border-slate-700/80 ${className}`}
    >
      {children}
    </kbd>
  );
}
