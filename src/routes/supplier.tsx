import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { PublicHeader } from "@/components/MarketingShell";
import { VendorOrders } from "@/components/VendorOrders";
export const Route = createFileRoute("/supplier")({
  head: () => ({
    meta: [
      { title: "Supplier orders — Haccora" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Supplier,
});
function Supplier() {
  const { user, hydrated, signOut } = useAuth();
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-3xl p-5 space-y-5">
        <h1 className="text-3xl font-bold">Supplier orders</h1>
        {!hydrated ? (
          <p>Checking access…</p>
        ) : !user ? (
          <Link to="/login" className="btn-red">
            Sign in to review orders
          </Link>
        ) : (
          <>
            <p>
              Review the latest 100 assigned orders. Updates go to the purchasing team. Only the
              kitchen can confirm receipt.
            </p>
            <VendorOrders actor={user.id} key={user.id} />
            <button onClick={() => void signOut()} className="min-h-12 underline">
              Sign out
            </button>
          </>
        )}
      </main>
    </>
  );
}
