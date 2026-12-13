import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// These check access themselves: Slack verifies request signatures, the socket
// verifies a session token, and invitation previews are meant to be public.
const isPublicRoute = createRouteMatcher([
  "/api/slack(.*)",
  "/api/health",
  "/api/socket(.*)",
  "/api/invitations/(.*)",
]);

const isProtectedRoute = createRouteMatcher(["/dashboard(.*)", "/onboarding(.*)", "/api(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req) && isProtectedRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)", "/", "/(api|trpc)(.*)"],
};
