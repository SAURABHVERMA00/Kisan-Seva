import { useState } from 'react';
import { cn } from '@/utils/cn';

const SIZES = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-14 text-lg',
} as const;

export interface AvatarProps {
  /** The person's or shop's name. Used for the initials and as the image's description. */
  name: string;
  /** A picture. Without one (or if it fails to load) the initials are shown. */
  src?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}

/** "Ravi Kumar" -> "RK", "Green Valley Agro Centre" -> "GV". */
function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.charAt(0) ?? '';
  const second = words.length > 1 ? (words[1]?.charAt(0) ?? '') : '';
  return (first + second).toUpperCase() || '?';
}

/** A round picture of a user or shop, falling back to their initials. */
export function Avatar({ name, src, size = 'md', className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft font-semibold text-primary',
        SIZES[size],
        className,
      )}
    >
      {showImage && src ? (
        <img
          src={src}
          alt={name}
          className="size-full object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span role="img" aria-label={name}>
          {getInitials(name)}
        </span>
      )}
    </span>
  );
}
