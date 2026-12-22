import * as React from "react";
import { cn } from "@/lib/utils";
import { EmojiTextarea } from "./emoji-textarea";

const field =
  "min-w-0 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50 user-invalid:border-destructive aria-invalid:border-destructive aria-invalid:ring-destructive/25";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(field, "h-9", className)} {...props} />;
}

/** Texto libre con botón de emojis; los campos de código (font-mono) o con `emoji={false}` van sin él. */
export function Textarea({ className, emoji, ...props }: React.ComponentProps<"textarea"> & { emoji?: boolean }) {
  const cls = cn(field, "min-h-20 py-2", className);
  if (emoji === false || className?.includes("font-mono")) return <textarea className={cls} {...props} />;
  return <EmojiTextarea className={cls} {...props} />;
}

export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn(field, "h-9 bg-background", className)} {...props} />;
}

export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("text-xs font-medium text-muted-foreground", className)} {...props} />;
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  const id = React.useId();
  const controls = React.Children.toArray(children);
  const index = controls.findIndex(child => React.isValidElement<{ type?: string }>(child) &&
    child.props.type !== "hidden" && [Input, Select, Textarea, "input", "select", "textarea"].some(type => type === child.type));
  const control = controls[index];
  const target = React.isValidElement<{ id?: string }>(control) ? control.props.id ?? id : undefined;
  if (React.isValidElement<{ id?: string }>(control)) controls[index] = React.cloneElement(control, { id: target });
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <Label htmlFor={target}>{label}</Label>
      {controls}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
