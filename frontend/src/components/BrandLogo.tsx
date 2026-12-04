'use client';

interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = 'w-52' }: BrandLogoProps) {
  return (
    <div
      className={`${className} aspect-[3.55/1] overflow-hidden bg-white select-none shrink-0`}
      aria-label="Future Fusion Info Tech"
    >
      <img
        src="/assets/aistudio/FUSION_39.jpg_02752a44.jpeg"
        alt="Future Fusion Info Tech — connecting ideas"
        referrerPolicy="no-referrer"
        className="w-full h-auto max-w-none -mt-[8.3%] block"
      />
    </div>
  );
}
