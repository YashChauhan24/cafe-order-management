import { Suspense } from "react";

import OrderTracking from "./order-tracking";

type TrackingPageProps = {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
};

export default function OrderTrackingPage(props: TrackingPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background px-5 py-10 text-foreground">
          <div className="mx-auto max-w-2xl text-muted">
            Loading order tracking...
          </div>
        </main>
      }
    >
      <OrderTrackingContent {...props} />
    </Suspense>
  );
}

async function OrderTrackingContent({
  params,
  searchParams,
}: TrackingPageProps) {
  const [{ orderId }, query] = await Promise.all([params, searchParams]);
  const token = Array.isArray(query.token) ? query.token[0] : query.token;
  return <OrderTracking orderId={orderId} token={token ?? ""} />;
}
