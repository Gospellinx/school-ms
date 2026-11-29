"use client";
import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * A password or PIN field with a show/hide toggle. `onShyChange` tells the frame when the secret is
 * being typed out of sight, so Linx can cover its eyes.
 */
export function PasswordInput({
  onShyChange,
  className,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & { onShyChange?: (shy: boolean) => void }) {
  const [shown, setShown] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  React.useEffect(() => onShyChange?.(focused && !shown), [focused, shown, onShyChange]);
  return (
    <div className="relative">
      <Input
        {...props}
        type={shown ? "text" : "password"}
        className={cn("pr-11", className)}
        onFocus={(e) => { setFocused(true); props.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
      />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? "Hide" : "Show"}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted hover:text-ink"
      >
        {shown ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
      </button>
    </div>
  );
}
