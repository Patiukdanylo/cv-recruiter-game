import { forwardRef, type ButtonHTMLAttributes } from 'react';

export const PrimaryButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
  function PrimaryButton({ className = '', type = 'button', ...props }, ref) {
    return <button ref={ref} type={type} className={`primary ${className}`} {...props} />;
  },
);
