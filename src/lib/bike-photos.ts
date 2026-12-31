/** The 4 photos of the motorbike itself. Keep in step with backend/src/deliveries/bike-photos.ts. */
export const BIKE_PHOTOS = [
  { kind: "bike-front", label: "Front" },
  { kind: "bike-back", label: "Back" },
  { kind: "bike-left", label: "Left side" },
  { kind: "bike-right", label: "Right side" },
] as const;

export const missingBikePhotos = (documents: string[] | undefined) => BIKE_PHOTOS.filter((p) => !(documents ?? []).includes(p.kind));

/** "Wednesday 6 January" (Ghana time). */
export const bikePhotosDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
