import NextLink from "next/link";
import type { ComponentProps } from "react";

type Variant = "filled" | "outlined";
type Size = "compact" | "large";

const base =
  "relative inline-flex items-center justify-center rounded-button font-sans whitespace-nowrap transition-colors before:absolute before:-inset-y-2 before:inset-x-0 before:content-['']";

const variants: Record<Variant, string> = {
  filled: "bg-pricing-blue text-white hover:bg-apple-blue",
  outlined:
    "bg-transparent text-ink shadow-subtle-2 hover:bg-studio-mist",
};

const sizes: Record<Size, string> = {
  compact: "h-7 px-3 text-compact-control",
  large: "h-11 px-[22px] text-body",
};

function classes(variant: Variant, size: Size, className?: string) {
  return [base, variants[variant], sizes[size], className]
    .filter(Boolean)
    .join(" ");
}

type ButtonLinkProps = ComponentProps<typeof NextLink> & {
  variant?: Variant;
  size?: Size;
};

export function ButtonLink({
  variant = "filled",
  size = "large",
  className,
  ...props
}: ButtonLinkProps) {
  return <NextLink className={classes(variant, size, className)} {...props} />;
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
};

export function Button({
  variant = "filled",
  size = "large",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={classes(variant, size, className)}
      {...props}
    />
  );
}
