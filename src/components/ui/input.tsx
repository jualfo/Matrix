"use client";
import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowDown01Icon, ArrowUp01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/arc/lib/icons";
import arcInput from "@/components/arc/input/input.module.css";
import arcTextarea from "@/components/arc/textarea/textarea.module.css";
import arcSelect from "@/components/arc/select/select.module.css";
import { motionTokensV2 as motionTokens } from "@/components/arc/lib/motion-tokens";
import { cn } from "@/lib/utils";
import { EmojiTextarea } from "./emoji-textarea";

/** Campo de texto con el estilo de Arc. Sigue siendo un <input> nativo, así que los formularios y FormData no cambian. */
export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn(arcInput.input, "min-w-0", className)} {...props} />;
});

/** Texto libre con el estilo de Arc y botón de emojis; los campos de código (font-mono) o con `emoji={false}` van sin él. */
export function Textarea({ className, emoji, ...props }: React.ComponentProps<"textarea"> & { emoji?: boolean }) {
  const cls = cn(arcTextarea.control, "min-h-20", className);
  if (emoji === false || className?.includes("font-mono")) return <textarea className={cls} {...props} />;
  return <EmojiTextarea className={cls} {...props} />;
}

type Opt = { value: string; label: React.ReactNode; text: string; disabled?: boolean };
const NONE = "__matrix_none__";

function readOptions(children: React.ReactNode): Opt[] {
  const out: Opt[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement<{ value?: string | number; children?: React.ReactNode; disabled?: boolean }>(child)) return;
    if (child.type === React.Fragment) {
      out.push(...readOptions(child.props.children));
      return;
    }
    if (child.type !== "option") return;
    const value = String(child.props.value ?? (typeof child.props.children === "string" ? child.props.children : ""));
    const text = React.Children.toArray(child.props.children).join("");
    out.push({ value, label: child.props.children, text, disabled: child.props.disabled });
  });
  return out;
}

type SelectProps = Omit<React.ComponentProps<"select">, "onChange" | "value" | "defaultValue"> & {
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (event: React.ChangeEvent<HTMLSelectElement>) => void;
};

/**
 * Lista desplegable: el Select de Arc (Radix) con sus animaciones, que acepta <option> como el <select> nativo.
 * Lleva un campo oculto con el valor real, así que los formularios siguen enviando lo mismo.
 */
export function Select({ className, children, value, defaultValue, onChange, name, required, disabled, id, form, ...rest }: SelectProps) {
  const reduce = useReducedMotion();
  const options = React.useMemo(() => readOptions(children), [children]);
  const enc = (v: string) => (v === "" ? NONE : v);
  const dec = (v: string) => (v === NONE ? "" : v);
  const first = options[0]?.value ?? "";
  const [own, setOwn] = React.useState(String(defaultValue ?? first));
  const current = value !== undefined ? String(value) : own;
  const shown = options.find((o) => o.value === current) ?? options[0];
  const label = (rest as { "aria-label"?: string })["aria-label"];
  return (
    <>
      <SelectPrimitive.Root
        value={enc(current)}
        disabled={disabled}
        onValueChange={(next) => {
          const v = dec(next);
          if (value === undefined) setOwn(v);
          const target = { value: v, name: name ?? "" } as HTMLSelectElement;
          onChange?.({ target, currentTarget: target } as React.ChangeEvent<HTMLSelectElement>);
        }}
      >
        <SelectPrimitive.Trigger id={id} aria-label={label} aria-required={required || undefined} className={cn(arcSelect.trigger, "min-w-0", className)}>
          <span className={arcSelect.srOnly}>
            <SelectPrimitive.Value />
          </span>
          <span className={arcSelect.valueText} aria-hidden="true">
            <AnimatePresence initial={false}>
              <motion.span
                key={current}
                data-placeholder={current === "" ? "" : undefined}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: "0.35em" }}
                animate={{ opacity: 1, y: 0, transition: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] } }}
                exit={{ opacity: 0, transition: { duration: motionTokens.duration.instant } }}
              >
                {shown?.label}
              </motion.span>
            </AnimatePresence>
          </span>
          <SelectPrimitive.Icon className={arcSelect.chevron}>
            <Icon icon={ArrowDown01Icon} size={16} />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content className={arcSelect.content} position="popper" sideOffset={4} collisionPadding={12}>
            <SelectPrimitive.ScrollUpButton className={arcSelect.scrollButton}>
              <Icon icon={ArrowUp01Icon} size={16} />
            </SelectPrimitive.ScrollUpButton>
            <SelectPrimitive.Viewport className={arcSelect.viewport}>
              {options.map((o) => (
                <SelectPrimitive.Item key={o.value || NONE} value={enc(o.value)} disabled={o.disabled} className={arcSelect.item} textValue={o.text}>
                  <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className={arcSelect.indicator}>
                    <Icon icon={Tick02Icon} size={16} />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
            <SelectPrimitive.ScrollDownButton className={arcSelect.scrollButton}>
              <Icon icon={ArrowDown01Icon} size={16} />
            </SelectPrimitive.ScrollDownButton>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
      {name && <input type="hidden" name={name} value={current} form={form} />}
    </>
  );
}

export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn(arcInput.label, "mb-0", className)} {...props} />;
}

/** Etiqueta + control + ayuda, con la tipografía de Arc. */
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  const id = React.useId();
  const controls = React.Children.toArray(children);
  const index = controls.findIndex(
    (child) =>
      React.isValidElement<{ type?: string }>(child) &&
      child.props.type !== "hidden" &&
      [Input, Select, Textarea, "input", "select", "textarea"].some((type) => type === child.type),
  );
  const control = controls[index];
  const target = React.isValidElement<{ id?: string }>(control) ? (control.props.id ?? id) : undefined;
  if (React.isValidElement<{ id?: string }>(control)) controls[index] = React.cloneElement(control, { id: target });
  return (
    <div className={cn("grid min-w-0 gap-[var(--space-2)]", className)}>
      <Label htmlFor={target}>{label}</Label>
      {controls}
      {hint && <p className="m-0 text-[length:var(--text-xs)] leading-[var(--leading-body)] text-[color:var(--text-muted)]">{hint}</p>}
    </div>
  );
}
