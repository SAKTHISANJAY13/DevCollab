import { SignIn } from "@clerk/nextjs";
import { clerkAuthTheme } from "@/lib/clerk-auth-theme";

export default function SignInPage() {
  return (
    <SignIn
      appearance={clerkAuthTheme}
      signUpUrl="/sign-up"
      fallbackRedirectUrl="/dashboard"
    />
  );
}

