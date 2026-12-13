import Link from "next/link";

import { buttonClassName } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 px-6">
      <div className="max-w-2xl text-center">
        <p className="mb-3 text-sm font-medium uppercase tracking-wider text-primary">
          DevCollab
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          Ship faster with your team
        </h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Projects, live Kanban boards and a project-aware AI assistant for small
          development teams.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Link href="/dashboard" className={buttonClassName({})}>
          Open dashboard
        </Link>
        <Link href="/sign-in" className={buttonClassName({ variant: "outline" })}>
          Sign in
        </Link>
      </div>
    </main>
  );
}
