import { Suspense } from "react";

import GuestMenu from "./guest-menu";

type MenuPageProps = {
  params: Promise<{ qrToken: string }>;
};

export default function MenuPage({ params }: MenuPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background px-5 py-10 text-foreground">
          <div className="mx-auto max-w-3xl text-muted">Loading cafe menu...</div>
        </main>
      }
    >
      <MenuPageContent params={params} />
    </Suspense>
  );
}

async function MenuPageContent({ params }: MenuPageProps) {
  const { qrToken } = await params;
  return <GuestMenu key={qrToken} qrToken={qrToken} />;
}
