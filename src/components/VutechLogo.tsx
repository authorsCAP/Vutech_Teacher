import React from "react";

interface VutechLogoProps {
  className?: string;
}

export const VutechLogo: React.FC<VutechLogoProps> = ({ className = "w-10 h-10" }) => {
  return (
    <img
      src="/assets/aistudio/Logo_f5e9dd46.jpg"
      alt="Logo Trường Đại học Công nghệ Kỹ thuật Vinh - VUTECH"
      referrerPolicy="no-referrer"
      className={`bg-white rounded-lg p-0.5 object-contain border border-slate-200/80 ${className}`}
    />
  );
};
