import React from "react";

interface PanelSkeletonProps {
  variant?: "grid" | "list" | "inspector";
  columns?: 2 | 3;
}

/**
 * Shimmer skeleton placeholder for sidebar & inspector panels while loading or switching tabs.
 * Intentionally omitted from Canvas (VideoPreview) and BottomTimeline.
 */
export const PanelSkeleton: React.FC<PanelSkeletonProps> = ({
  variant = "grid",
  columns = 3,
}) => {
  if (variant === "inspector") {
    return (
      <div
        data-testid="panel-skeleton-loader"
        aria-label="Loading inspector"
        className="p-3.5 space-y-4"
      >
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-lg dv-skeleton shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-24 rounded dv-skeleton" />
            <div className="h-2.5 w-full rounded dv-skeleton" />
          </div>
        </div>
        <div className="space-y-3 pt-1">
          <div className="h-7 w-full rounded-lg dv-skeleton" />
          <div className="h-7 w-full rounded-lg dv-skeleton" />
          <div className="h-7 w-4/5 rounded-lg dv-skeleton" />
        </div>
        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="h-7 rounded-lg dv-skeleton" />
          <div className="h-7 rounded-lg dv-skeleton" />
          <div className="h-7 rounded-lg dv-skeleton" />
        </div>
        <div className="h-9 w-full rounded-xl dv-skeleton" />
      </div>
    );
  }

  if (variant === "list") {
    return (
      <div
        data-testid="panel-skeleton-loader"
        aria-label="Loading panel items"
        className="p-3.5 space-y-3"
      >
        <div className="h-8 w-full rounded-lg dv-skeleton" />
        <div className="flex gap-1.5">
          <div className="h-6 w-12 rounded-md dv-skeleton" />
          <div className="h-6 w-14 rounded-md dv-skeleton" />
          <div className="h-6 w-14 rounded-md dv-skeleton" />
        </div>
        <div className="space-y-2 pt-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-12 w-full rounded-xl dv-skeleton" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="panel-skeleton-loader"
      aria-label="Loading gallery"
      className="p-3.5 space-y-3"
    >
      <div className="h-8 w-full rounded-lg dv-skeleton" />
      <div className="flex gap-1.5">
        <div className="h-6 w-10 rounded-md dv-skeleton" />
        <div className="h-6 w-12 rounded-md dv-skeleton" />
        <div className="h-6 w-12 rounded-md dv-skeleton" />
        <div className="h-6 w-14 rounded-md dv-skeleton" />
      </div>
      <div
        className={`grid gap-2 pt-0.5 ${
          columns === 2 ? "grid-cols-2" : "grid-cols-3"
        }`}
      >
        {Array.from({ length: columns === 2 ? 6 : 9 }).map((_, i) => (
          <div key={i} className="space-y-1">
            <div
              className={`${
                columns === 2 ? "h-16" : "aspect-square"
              } w-full rounded-xl dv-skeleton`}
            />
            <div className="h-2.5 w-3/4 mx-auto rounded dv-skeleton" />
          </div>
        ))}
      </div>
    </div>
  );
};
