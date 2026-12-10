import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/routes";

export default function AdminRootPage() {
  redirect(ROUTES.admin);
}
