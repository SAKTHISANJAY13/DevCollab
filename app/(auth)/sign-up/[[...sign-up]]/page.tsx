import { SignUp } from "@clerk/nextjs";
import { clerkAuthTheme } from "@/lib/clerk-auth-theme";

export default function SignUpPage() {
  return (
    <SignUp
      appearance={clerkAuthTheme}
      signInUrl="/sign-in"
      fallbackRedirectUrl="/dashboard"
    />
  );
}

