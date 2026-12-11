import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  BookOpen,
  FileText,
  FolderKanban,
  Home,
  LifeBuoy,
  PackageOpen,
  Settings2,
  Shirt,
  Ticket,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCurrentUserPermissions } from "@/lib/authz";

export const metadata = {
  title: "Ajuda – avia!",
  description: "Como usar cada área do avia!: documentos, pessoas, modelos prontos, projetos, borderô e lojinha.",
};

type HelpArea = {
  id: string;
  icon: LucideIcon;
  title: string;
  summary: string;
  points: React.ReactNode[];
  href: string;
  cta: string;
  /** A deeper guide for this area, when there is one. */
  guide?: { href: string; label: string };
};

const DOCUMENT_AREAS: HelpArea[] = [
  {
    id: "documentos",
    icon: FileText,
    title: "Documentos",
    summary: "Seus modelos .docx, preenchidos automaticamente com os dados de cada pessoa.",
    points: [
      <>Num arquivo do Word, marque os trechos que mudam com <span className="font-mono text-primary">##coringas##</span>, como <span className="font-mono text-primary">##NOME##</span> ou <span className="font-mono text-primary">##CPF##</span>, e envie em <strong>Novo Modelo</strong>.</>,
      <>Abra o modelo, escolha uma pessoa já cadastrada (ou preencha em branco) e clique em <strong>Salvar e Gerar</strong>: o .docx preenchido é baixado.</>,
      <>Use <strong>etiquetas</strong> para organizar os modelos (por edital, por tipo de pessoa…) e filtrar a lista.</>,
    ],
    href: "/documentos",
    cta: "Ir para Documentos",
    guide: { href: "/ajuda/modelos", label: "Guia completo de modelos e coringas" },
  },
  {
    id: "pessoas",
    icon: Users,
    title: "Pessoas",
    summary: "Os dados de pessoas físicas e jurídicas, guardados para você não digitar de novo.",
    points: [
      <>Crie uma pessoa em <strong>Nova pessoa</strong>, ou deixe que ela seja salva quando você gerar um documento: os campos com <strong>Salvar</strong> ligado ficam guardados para a próxima vez.</>,
      <>Aqui você confere, corrige, copia ou apaga os dados de cada pessoa.</>,
      <>Os <strong>agrupamentos</strong> (um espetáculo, um teatro, uma equipe) organizam a lista de pessoas na hora de escolher quem vai no documento.</>,
    ],
    href: "/pessoas",
    cta: "Ir para Pessoas",
  },
  {
    id: "modelos-prontos",
    icon: PackageOpen,
    title: "Modelos Prontos",
    summary: "Modelos de editais que já vêm com os coringas no lugar.",
    points: [
      <>Procure o edital pela categoria e baixe o modelo.</>,
      <>Envie o arquivo baixado em <strong>Documentos</strong> e ele já está pronto para gerar.</>,
    ],
    href: "/modelos-prontos",
    cta: "Ver Modelos Prontos",
  },
];

const PROJECTS_AREA: HelpArea = {
  id: "projetos",
  icon: FolderKanban,
  title: "Projetos",
  summary: "Orçamento, pagamentos e documentação de cada projeto cultural.",
  points: [
    <>Crie o projeto e envie a <strong>planilha de orçamento</strong> (.xlsx): cada linha vira uma <strong>rubrica</strong>, com o valor previsto.</>,
    <>Em <strong>Registrar pagamento</strong>, informe a rubrica, o favorecido, o valor e o tipo de pagamento. Os documentos que faltam (contrato, nota fiscal, recibo…) aparecem como <strong>pendências</strong>.</>,
    <><strong>Rubricas</strong> mostra quanto foi previsto, pago e quanto ainda resta em cada uma, e avisa quando alguma estoura. <strong>Linha do tempo</strong> lista os pagamentos por mês.</>,
    <>Para um remanejamento, envie a nova versão da planilha em <strong>Planilha e versões</strong>: você vê o que muda antes de aplicar, e nenhum pagamento é apagado.</>,
    <>Em <strong>Tipos de pagamento</strong> você define quais documentos cada tipo exige.</>,
  ],
  href: "/projetos",
  cta: "Ir para Projetos",
};

const BORDERO_AREA: HelpArea = {
  id: "bordero",
  icon: Ticket,
  title: "Borderô",
  summary: "Público e bilheteria de cada apresentação, e o histórico dos espetáculos.",
  points: [
    <>Em <strong>Nova apresentação</strong>, registre data, local, ingressos vendidos (inteiras, meias, convites…), o que ficou com o espaço, gastos e cachê. Se está começando e já tem o histórico numa planilha, a tela vazia oferece <strong>Importar da planilha</strong>, para trazer tudo de uma vez.</>,
    <>Abra uma apresentação para ver e <strong>imprimir o borderô</strong> dela.</>,
    <>Em <strong>Análise</strong>, veja público e resultado por ano, mês ou apresentação. Clique numa barra ou numa linha para fazer um <strong>recorte</strong> e exportá-lo.</>,
  ],
  href: "/bordero",
  cta: "Ir para o Borderô",
};

const MERCH_AREA: HelpArea = {
  id: "lojinha",
  icon: Shirt,
  title: "Lojinha",
  summary: "Venda das camisas e controle do estoque.",
  points: [
    <>Em <strong>Vender</strong>, toque no tamanho da camisa e confirme. Errou? Use <strong>Desfazer</strong> no aviso que aparece.</>,
    <>Em <strong>Estoque</strong>, cadastre as cores, os tamanhos, as quantidades e o preço.</>,
    <>Em <strong>Vendas</strong>, veja tudo o que foi vendido.</>,
  ],
  href: "/merch",
  cta: "Ir para a Lojinha",
};

const ADMIN_AREA: HelpArea = {
  id: "admin",
  icon: Settings2,
  title: "Admin",
  summary: "Quem pode usar cada área e a biblioteca de Modelos Prontos.",
  points: [
    <>Em <strong>Usuários e acessos</strong>, dê a cada e-mail os papéis que liberam as áreas.</>,
    <>Publique e organize os <strong>Modelos Prontos</strong>, um por vez ou em lote.</>,
  ],
  href: "/admin",
  cta: "Abrir o Admin",
};

export default function AjudaPage() {
  return (
    <div className="min-h-screen pb-28 overflow-x-hidden">
      <main className="container mx-auto px-4 pt-28">
        <div className="max-w-4xl mx-auto space-y-12">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary shrink-0">
              <BookOpen className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h1 className="text-3xl font-bold tracking-tight text-foreground">Ajuda</h1>
              <p className="text-muted-foreground max-w-2xl">
                O que cada área do <span className="font-logo font-normal text-logo">avia!</span> faz e como usar.
              </p>
            </div>
          </div>

          <GettingAround />

          <section aria-labelledby="ajuda-papelada" className="space-y-4">
            <h2 id="ajuda-papelada" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Papelada
            </h2>
            {DOCUMENT_AREAS.map((area) => (
              <AreaHelp key={area.id} area={area} />
            ))}
          </section>

          <Suspense fallback={null}>
            <RoleAreasHelp />
          </Suspense>

          <div className="bg-primary/5 border border-primary/20 rounded-2xl p-6 flex items-start gap-3">
            <LifeBuoy className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Não achou o que procurava?</p>
              <p className="text-sm text-muted-foreground">
                Encontrou um erro ou ficou com dúvida?{" "}
                <a
                  href="mailto:fernando.pr@gmail.com?subject=Contato%20via%20avia!"
                  className="font-medium text-primary hover:underline underline-offset-4"
                >
                  Fale com a gente
                </a>
                .
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

/** The areas that depend on the person's roles: only the ones they can open are explained. */
async function RoleAreasHelp() {
  await connection();
  const permissions = await getCurrentUserPermissions();

  const areas = [
    permissions.has("projects:use") && PROJECTS_AREA,
    permissions.has("bordero:manage") && BORDERO_AREA,
    permissions.has("merch:sell") && MERCH_AREA,
  ].filter((area): area is HelpArea => Boolean(area));
  const showAdmin = permissions.has("prepared_templates:manage") || permissions.has("users:manage");

  return (
    <>
      {areas.length > 0 && (
        <section aria-labelledby="ajuda-areas" className="space-y-4">
          <h2 id="ajuda-areas" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Suas áreas
          </h2>
          {areas.map((area) => (
            <AreaHelp key={area.id} area={area} />
          ))}
        </section>
      )}
      {showAdmin && (
        <section aria-labelledby="ajuda-admin" className="space-y-4">
          <h2 id="ajuda-admin" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Admin
          </h2>
          <AreaHelp area={ADMIN_AREA} />
        </section>
      )}
    </>
  );
}

function GettingAround() {
  return (
    <section aria-labelledby="ajuda-comeco" className="bg-card border border-border rounded-2xl p-6 space-y-4">
      <div className="flex items-center gap-3">
        <Home className="w-5 h-5 text-primary" />
        <h2 id="ajuda-comeco" className="text-xl font-bold text-foreground">Para começar</h2>
      </div>
      <ul className="space-y-2 text-sm text-muted-foreground leading-relaxed list-disc pl-5">
        <li>
          A <Link href="/" className="font-medium text-foreground underline underline-offset-4 hover:text-primary">página inicial</Link> tem
          um cartão para cada área que você pode usar, com os números do momento e atalhos para o que se faz mais.
        </li>
        <li>
          Clique na <strong>estrela</strong> de um modelo ou de um projeto para fixá-lo nos <strong>Favoritos</strong>, no topo da página inicial.
        </li>
        <li>
          O menu mostra só as áreas liberadas para você. Se precisar de outra, peça acesso a quem administra o avia!.
        </li>
      </ul>
    </section>
  );
}

function AreaHelp({ area }: { area: HelpArea }) {
  const Icon = area.icon;
  return (
    <article id={area.id} className="scroll-mt-24 bg-card border border-border rounded-2xl p-6 space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center text-primary shrink-0">
          <Icon className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-foreground">{area.title}</h3>
          <p className="text-sm text-muted-foreground">{area.summary}</p>
        </div>
      </div>

      <ul className="space-y-2 text-sm text-muted-foreground leading-relaxed list-disc pl-5 sm:ml-13">
        {area.points.map((point, i) => (
          <li key={i}>{point}</li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 sm:ml-13">
        <Button asChild size="sm" variant="outline">
          <Link href={area.href}>
            {area.cta}
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
        {area.guide && (
          <Link
            href={area.guide.href}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4"
          >
            <BookOpen className="w-4 h-4" />
            {area.guide.label}
          </Link>
        )}
      </div>
    </article>
  );
}
