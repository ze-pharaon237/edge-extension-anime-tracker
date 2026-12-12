import type { JSX } from 'preact';
import { useState } from 'preact/hooks';

interface CoverProps {
  readonly src: string | null;
  readonly title: string;
  readonly class?: string;
}

/** Jaquette distante, ou tuile "screentone" avec l'initiale si elle est absente ou ne charge pas. */
export function Cover({ src, title, class: className = '' }: CoverProps): JSX.Element {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src !== null && failedSrc !== src;
  const initial = Array.from(title.trim())[0]?.toUpperCase() ?? '?';

  return (
    <div class={`tone relative overflow-hidden border-2 border-edge ${className}`}>
      {showImage ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          class="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span class="stamp absolute inset-0 flex items-center justify-center text-3xl text-fuji">{initial}</span>
      )}
    </div>
  );
}
