import type { ComponentProps } from "react";

type MediaFrameProps = ComponentProps<"div"> & {
  surface?: "white" | "mist";
};

export function MediaFrame({
  surface = "white",
  className,
  ...props
}: MediaFrameProps) {
  return (
    <div
      className={[
        surface === "mist" ? "bg-studio-mist" : "bg-gallery-white",
        "relative overflow-hidden rounded-card",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
