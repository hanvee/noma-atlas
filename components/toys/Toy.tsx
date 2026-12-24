import type { CSSProperties } from "react";
import { TOY_SHEET, type Toy as ToyName } from "@/lib/plan/toys";

const COLUMNS = 8;

/** Where a toy sits in public/toys.webp, as the custom properties `.toy` reads. */
export function toyStyle(name: ToyName): CSSProperties {
  const index = TOY_SHEET.indexOf(name);
  return { "--i": index % COLUMNS, "--j": Math.floor(index / COLUMNS) } as CSSProperties;
}

/** A decorative clay toy. The text next to it always says the same thing. */
export function Toy({
  name,
  className = "",
  style,
  ...rest
}: {
  name: ToyName;
  className?: string;
  style?: CSSProperties;
  "data-k"?: string;
}) {
  return (
    <i
      aria-hidden
      className={`toy ${className}`}
      style={{ ...toyStyle(name), ...style }}
      {...rest}
    />
  );
}
