import NextLink from "next/link";
import type { ComponentProps } from "react";

export function Link({ className, ...props }: ComponentProps<typeof NextLink>) {
  return (
    <NextLink
      className={[
        "rounded-link text-apple-blue underline-offset-4 hover:underline",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
