import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface FallbackImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function FallbackImage({ src, alt, className = '', fallbackLabel }: FallbackImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0F1B3D] via-[#1E2B58] to-[#3B2667] text-white/90 p-6 ${className}`}
        role="img"
        aria-label={alt}
      >
        <BookOpen className="w-8 h-8 mb-2 opacity-75" />
        <span className="text-sm font-medium text-center max-w-xs">{fallbackLabel || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
