import type { Metadata } from "next";
import { AuthBrandPanel } from "@/components/auth/auth-brand-panel";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = {
  title: "Create your account",
  description:
    "Create a SHONAX user account. Public registration is limited to the user role.",
};

export default function SignupPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-5 pb-16 pt-8 sm:px-8 lg:pb-20 lg:pt-12">
      <div className="grid items-stretch gap-6 lg:grid-cols-[0.95fr_1.05fr] xl:gap-10">
        <div className="order-2 lg:order-1">
          <AuthBrandPanel variant="register" />
        </div>

        <div className="order-1 w-full lg:order-2">
          <SignupForm />
        </div>
      </div>
    </div>
  );
}
