import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/bordero/PrintButton";
import { audienceOf, boxOfficeOf, formatDateBR, resultOf } from "@/lib/bordero";
import { formatPrice } from "@/lib/money";
import { getBorderoPerformance } from "@/services/bordero-services";

/** The night's box office report, laid out to be printed or saved as PDF. getBorderoPerformance checks access. */
export default async function BorderoPerformancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getBorderoPerformance(id);
  if (!p) notFound();

  const tickets = [
    { label: "Inteiras", count: p.fullCount, price: p.fullPrice, total: p.fullCount * p.fullPrice },
    { label: "Meias", count: p.halfCount, price: p.halfPrice, total: p.halfCount * p.halfPrice },
    { label: "Pague quanto puder", count: p.pqpCount, price: null, total: p.pqpAmount },
    { label: "Entrada franca", count: p.freeCount, price: null, total: 0 },
    { label: "Convites", count: p.guestCount, price: null, total: 0 },
  ].filter((line) => line.count > 0 || line.total > 0);

  const settlement = [
    { label: "Bilheteria", value: boxOfficeOf(p) },
    { label: "Ficou com o espaço", value: -p.venueShare },
    { label: "Gastos", value: -p.expenses },
    { label: "Cachê", value: p.fee },
  ].filter((line, index) => index === 0 || line.value !== 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm">
          <Link href="/bordero">
            <ArrowLeft />
            Apresentações
          </Link>
        </Button>
        <PrintButton />
      </div>

      <article className="mx-auto max-w-2xl space-y-6 rounded-2xl border bg-card p-6 shadow-sm sm:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="space-y-1 border-b pb-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Borderô</p>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">{p.showName}</h2>
          <p className="text-sm text-muted-foreground">
            {formatDateBR(p.date)}
            {p.time && ` · ${p.time}`}
            {p.venue && ` · ${p.venue}`}
            {p.city && ` · ${p.city}`}
          </p>
          {(p.kind || p.event) && (
            <p className="text-sm text-muted-foreground">{[p.kind, p.event].filter(Boolean).join(" · ")}</p>
          )}
        </header>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Ingressos</h3>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th scope="col" className="py-1.5 text-left font-medium">Tipo</th>
                <th scope="col" className="py-1.5 text-right font-medium">Qtd.</th>
                <th scope="col" className="py-1.5 text-right font-medium">Valor</th>
                <th scope="col" className="py-1.5 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {tickets.map((line) => (
                <tr key={line.label}>
                  <td className="py-1.5">{line.label}</td>
                  <td className="py-1.5 text-right tabular-nums">{line.count}</td>
                  <td className="py-1.5 text-right tabular-nums text-muted-foreground">{line.price === null ? "—" : formatPrice(line.price)}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatPrice(line.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 font-semibold">
                <td className="py-1.5">Público</td>
                <td className="py-1.5 text-right tabular-nums">{audienceOf(p)}</td>
                <td />
                <td className="py-1.5 text-right tabular-nums">{formatPrice(boxOfficeOf(p))}</td>
              </tr>
            </tfoot>
          </table>
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Fechamento</h3>
          <dl className="divide-y text-sm">
            {settlement.map((line) => (
              <div key={line.label} className="flex justify-between py-1.5">
                <dt>{line.label}</dt>
                <dd className="tabular-nums">{formatPrice(line.value)}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t-2 py-1.5 font-semibold">
              <dt>Resultado</dt>
              <dd className="tabular-nums">{formatPrice(resultOf(p))}</dd>
            </div>
          </dl>
        </section>

        {(p.conditions || p.notes) && (
          <section className="space-y-1 text-sm">
            {p.conditions && (
              <p>
                <span className="font-medium">Condições:</span> {p.conditions}
              </p>
            )}
            {p.notes && <p className="whitespace-pre-line text-muted-foreground">{p.notes}</p>}
          </section>
        )}
      </article>
    </div>
  );
}
