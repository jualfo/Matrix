"use client";
import { useState } from "react";
import { ColorPicker } from "@/components/arc/color-picker/color-picker";

export function ColorField({ initial, palette }: { initial: string; palette?: string[] }) {
  const [color, setColor] = useState(initial);
  return (
    <div className="min-w-0">
      <ColorPicker label="Color" value={color} onValueChange={hex => setColor(hex.slice(0, 7))}
        defaultSwatches={palette?.map(color => ({ id: color, color }))} />
      <input type="hidden" name="color" value={color} />
    </div>
  );
}
