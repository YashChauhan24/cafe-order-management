import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ACCESS_COOKIE } from "@/lib/auth/constants";
import { authorizeConsoleToken } from "@/lib/auth/authorization";

import OrderQueue from "./order-queue";

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background px-5 py-8 text-foreground sm:px-10">
          <div className="mx-auto max-w-6xl py-16 text-muted">
            Loading your order queue...
          </div>
        </main>
      }
    >
      <OrdersWorkspace />
    </Suspense>
  );
}

async function OrdersWorkspace() {
  const accessToken = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  const staff = await authorizeConsoleToken(accessToken, ["owner", "manager"]);
  if (!staff) {
    redirect("/console/login");
  }

  return <OrderQueue />;
}
