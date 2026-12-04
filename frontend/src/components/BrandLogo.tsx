
'use client';

interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = 'w-52' }: BrandLogoProps) {
  return (
    <div
      className={`${className} aspect-[3.55/1] overflow-hidden bg-white rounded-xl select-none shrink-0`}
      aria-label="Future Fusion Info Tech"
    >
      <img
        src="/FFITEMS/assets/aistudio/future-fusion-logo.jpeg"
        alt="Future Fusion Info Tech"
        className="w-full h-full object-contain block"
      />
    </div>
  );
}
