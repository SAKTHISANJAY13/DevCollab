export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Always light, independent of the dark theme used by the rest of the app.
    <main className="flex min-h-dvh w-full items-center justify-center bg-zinc-100 px-4 py-10 text-zinc-900 [color-scheme:light]">
      <div className="flex w-full max-w-[25rem] justify-center">{children}</div>
    </main>
  );
}
