import React from 'react';

interface AvatarProps {
  name: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-7 h-7 text-xs',
  md: 'w-9 h-9 text-sm',
  lg: 'w-12 h-12 text-base',
};

export function Avatar({ name, color = '#4F46E5', size = 'sm' }: AvatarProps) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  return (
    <div
      style={{ backgroundColor: color }}
      className={`${SIZE_MAP[size]} rounded-full font-semibold text-white inline-flex items-center justify-center shrink-0 ring-2 ring-white dark:ring-obsidian-900 select-none`}
      title={name}
    >
      {initials || '?'}
    </div>
  );
}
