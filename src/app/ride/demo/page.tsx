import { notFound } from "next/navigation";
import { RiderPrototype } from "@/components/ride/RiderPrototype";

/** The design preview with sample data. Only on a developer's computer, never on the live site. */
export default function RideDemoPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <RiderPrototype />;
}
