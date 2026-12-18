import { redirect } from "next/navigation";

/** Old address of the real rider app: it now lives at /ride. */
export default function RiderLivePage() {
  redirect("/ride");
}
