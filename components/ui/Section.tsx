import type { ComponentProps } from "react";

type SectionProps = ComponentProps<"section"> & {
  tone?: "white" | "mist";
};

export function Section({ tone = "white", className, ...props }: SectionProps) {
  return (
    <section
      className={[
        tone === "mist" ? "bg-studio-mist" : "bg-gallery-white",
        "py-16 md:py-section",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
