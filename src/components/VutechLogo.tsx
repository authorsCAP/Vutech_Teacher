import React from "react";

interface VutechLogoProps {
  className?: string;
}

export const VutechLogo: React.FC<VutechLogoProps> = ({ className = "w-10 h-10" }) => {
  return (
    <img
      src="/assets/vutech-logo.png"
      alt="Logo Trường Đại học Công nghệ Kỹ thuật Vinh - VUTECH"
      width={64}
      height={64}
      decoding="async"
      className={`bg-white rounded-lg p-0.5 object-contain border border-slate-200/80 ${className}`}
    />
  );
};
