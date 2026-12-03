"use client";

import { useDeferredValue, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, CircleX, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  audienceOf,
  boxOfficeOf,
  formatDateBR,
  MAX_PASTE_LENGTH,
  parseBorderoPaste,
  resultOf,
  type ImportIssue,
} from "@/lib/bordero";
import { formatPrice } from "@/lib/money";
import { importBorderoAction } from "@/services/bordero-actions";

const PREVIEW_ROWS = 8;

export function BorderoImport() {
  const router = useRouter();
  const [text, setText] = useState("");
  const deferred = useDeferredValue(text);
  const [pending, startTransition] = useTransition();
  const parsed = deferred.trim() ? parseBorderoPaste(deferred) : null;
  const canImport = !!parsed && parsed.errors.length === 0 && parsed.rows.length > 0 && deferred === text;

  const submit = () =>
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof importBorderoAction>>;
      try {
        result = await importBorderoAction(text);
      } catch {
        toast.error("Não foi possível falar com o servidor. Confira a conexão e tente de novo.");
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { imported, skipped } = result.data;
      toast.success(
        `${imported} ${imported === 1 ? "apresentação importada" : "apresentações importadas"}` +
          (skipped ? ` · ${skipped} já existia${skipped === 1 ? "" : "m"}` : "")
      );
      setText("");
      router.push("/bordero");
    });

  return (
    <div className="space-y-5">
      <section className="space-y-2 rounded-2xl border bg-card p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-foreground">Trazer o histórico da planilha</h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Na planilha, selecione a aba Borderô inteira, <strong className="text-foreground">com o cabeçalho</strong> (clique no canto entre A e 1).</li>
          <li>Copie (Ctrl+C) e cole abaixo (Ctrl+V).</li>
          <li>Confira a prévia e importe. Colar de novo não duplica: apresentações iguais (espetáculo, data, horário e local) são puladas.</li>
        </ol>
        <p className="text-xs text-muted-foreground">
          As colunas são reconhecidas pelo nome, em qualquer ordem. Totais (público, bilheteria, receita) são recalculados; quando o valor da planilha
          for diferente do calculado, a prévia avisa. &quot;Seguidores face&quot; vai para as observações.
        </p>
      </section>

      <Textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={"Espetáculo\t#\tData\tHorário\tCidade\tLocal\t…\nDeslenhar\t1\t28/04/2018\t18h\tRecife\t…"}
        aria-label="Células coladas da planilha"
        rows={8}
        maxLength={MAX_PASTE_LENGTH}
        spellCheck={false}
        className="font-mono text-xs"
      />

      {parsed && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{parsed.rows.length}</span> {parsed.rows.length === 1 ? "linha pronta" : "linhas prontas"}
            {parsed.errors.length > 0 && (
              <>
                {" "}· <span className="font-medium text-destructive">{parsed.errors.length} com erro</span>
              </>
            )}
            {parsed.warnings.length > 0 && <> · {parsed.warnings.length} {parsed.warnings.length === 1 ? "aviso" : "avisos"}</>}
          </p>

          <IssueList
            issues={parsed.errors}
            icon={<CircleX className="size-4 text-destructive" aria-hidden />}
            title="Erros (corrija na planilha e cole de novo)"
          />
          <IssueList
            issues={parsed.warnings}
            icon={<AlertTriangle className="size-4 text-amber-600 dark:text-amber-400" aria-hidden />}
            title="Avisos (a importação segue com o valor calculado)"
          />

          {parsed.rows.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border bg-card shadow-sm">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-left font-medium">Linha</th>
                    <th scope="col" className="px-3 py-2 text-left font-medium">Espetáculo</th>
                    <th scope="col" className="px-3 py-2 text-left font-medium">Data</th>
                    <th scope="col" className="px-3 py-2 text-left font-medium">Evento</th>
                    <th scope="col" className="px-3 py-2 text-left font-medium">Local</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Público</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Bilheteria</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {parsed.rows.slice(0, PREVIEW_ROWS).map((row) => (
                    <tr key={row.line}>
                      <td className="px-3 py-2 tabular-nums text-muted-foreground">{row.line}</td>
                      <td className="px-3 py-2">{row.showName}</td>
                      <td className="px-3 py-2 tabular-nums">{formatDateBR(row.date)}</td>
                      <td className="px-3 py-2">{row.event}</td>
                      <td className="px-3 py-2 text-muted-foreground">{[row.venue, row.city].filter(Boolean).join(" · ")}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{audienceOf(row)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatPrice(boxOfficeOf(row))}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatPrice(resultOf(row))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {parsed.rows.length > PREVIEW_ROWS && (
                <p className="border-t px-3 py-2 text-xs text-muted-foreground">e mais {parsed.rows.length - PREVIEW_ROWS} linhas…</p>
              )}
            </div>
          )}

          <Button onClick={submit} disabled={!canImport || pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Upload />}
            Importar {parsed.rows.length} {parsed.rows.length === 1 ? "apresentação" : "apresentações"}
          </Button>
        </div>
      )}
    </div>
  );
}

function IssueList({ issues, icon, title }: { issues: ImportIssue[]; icon: React.ReactNode; title: string }) {
  if (issues.length === 0) return null;
  return (
    <details open={issues.length <= 10} className="rounded-xl border bg-card px-4 py-3 text-sm">
      <summary className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
        {icon}
        {title} ({issues.length})
      </summary>
      <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto text-muted-foreground">
        {issues.map((issue, index) => (
          <li key={index}>
            {issue.line > 0 && <span className="tabular-nums text-foreground">Linha {issue.line}: </span>}
            {issue.message}
          </li>
        ))}
      </ul>
    </details>
  );
}
