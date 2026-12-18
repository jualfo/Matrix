"use client";
import { useState } from "react";
import { OtpInput } from "@/components/arc/otp-input/otp-input";

export function TokenInput({ value, onChange, autoFocus = true }: {
  value?: string; onChange?: (value: string) => void; autoFocus?: boolean;
}) {
  const [local, setLocal] = useState("");
  const code = value ?? local;
  return (
    <div className="min-w-0">
      <OtpInput label="Código de verificación" length={6} value={code}
        onChange={onChange ?? setLocal} autoFocus={autoFocus} />
      <input type="hidden" name="code" value={code} />
    </div>
  );
}
