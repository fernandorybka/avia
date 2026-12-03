import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Ticket } from "lucide-react";
import { can } from "@/lib/authz";
import { BorderoNav, BorderoSkeleton } from "@/components/bordero/BorderoNav";

// The heading renders at once; the access check, tabs and content stream inside Suspense
export default function BorderoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen pb-20 overflow-x-hidden print:min-h-0 print:pb-0">
      <main className="container mx-auto px-4 pt-24 print:pt-0">
        <div className="max-w-7xl mx-auto space-y-5">
          <div className="flex items-center gap-3 print:hidden">
            <div className="w-11 h-11 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
              <Ticket className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Borderô</h1>
          </div>
          <Suspense fallback={<BorderoSkeleton />}>
            <BorderoAccessGate>{children}</BorderoAccessGate>
          </Suspense>
        </div>
      </main>
    </div>
  );
}

async function BorderoAccessGate({ children }: { children: React.ReactNode }) {
  await connection();
  if (!(await can("bordero:manage"))) {
    notFound();
  }

  return (
    <>
      <BorderoNav />
      {children}
    </>
  );
}
