// TEMPORARY visual preview with sample data — delete before committing
import { PerformanceList } from "@/components/bordero/PerformanceList";
import { BorderoAnalysis } from "@/components/bordero/BorderoAnalysis";
import { BorderoNav } from "@/components/bordero/BorderoNav";
import { parseBorderoPaste } from "@/lib/bordero";

const H = "Espetáculo\t#\tData\tHorário\tCidade\tLocal\tTipo\tEvento\tCondições\tFranca\tPQP\tInteiras\tMeias\tConvites\tValor Inteira\tValor Meia\tTotal Público\tReceita Bilheteria\tValor Espaço\tGastos\tCachê\tReceita";
const R = `Deslenhar	1	28/04/2018	18h	Recife	Centro Cultural Correios	Temporada	2018.01	Gratuito por contrapartida	0	0	0	0	65	0	0	65	0	0	0	0	0
Deslenhar	3	19/05/2018	18h	Olinda	Solar da Marquesa	Temporada	2018.01	30% da bilheteria - não cobraram	0	0	0	3	3	20	10	6	30	0	0	0	30
Deslenhar	4	16/06/2018	18h	Recife	Casa Cultural Villa Ritinha	Temporada	2018.01	Não cobrou	0	0	1	13	1	20	10	15	150	0	0	0	150
Deslenhar	6	09/07/2018	19h	Vila De Nazaré	Esperantivo	Festival	Festival da Primavera de Vila de Nazaré	Pague quanto puder	0	180	0	0	0	0	0	46	180	0	0	0	180
Deslenhar	7	16/09/2018	18h	Recife	Marco Camarotti	Festival	Transborda 2018	Cachê nosso, bilheteria do festival	0	0	0	11	28	20	10	39	0	0	0	3000	3000
Deslenhar	14	04/11/2019	18h	Fortaleza	centro cultural banco do nordeste	Ocupação	Edital de Ocupação CCBNB 2019	Gratuito	37	0	0	0	0	0	0	37	0	0	0	2000	2000
Deslenhar	21	31/05/2019	20h	Recife	Casa Maravilhas	Temporada	2019.01	Pague quanto puder - 30% do espaço	0	373	0	0	0	0	0	43	373	111.9	0	0	261.1
Deslenhar	23	06/07/2019	20h	Recife	Casa Maravilhas	Temporada	2019.01	Pague quanto puder - 30% do espaço	0	578	0	0	0	0	0	52	578	173.4	10	0	394.6
Tão de Perto	1	20/01/2021	20h	Virtual	Nas Nossas Casas	Temporada	Aldir Blanc 2021.01	Contribuição Voluntária	0	339	0	0	0	0	0	21	339	0	0	1750	2089
Tão de Perto	2	21/01/2021	20h	Virtual	Nas Nossas Casas	Temporada	Aldir Blanc 2021.01	Contribuição Voluntária	0	339	0	0	0	0	0	15	339	0	0	1750	2089
Quando um lugar teima em não desaparecer	1	10/03/2025	19h	Recife	Hermilo	Temporada	2025.01	Bilheteria	0	0	20	10	4	40	20	34	1000	300	0	0	700
Quando um lugar teima em não desaparecer	2	15/08/2026	19h	Recife	Compaz Ariano Suassuna	Temporada	2026.02	Cachê + bilheteria	0	0	15	12	3	50	25	30	1050	0	0	6500	7550`;

const rows = parseBorderoPaste(`${H}\n${R}`).rows;
const shows = [...new Set(rows.map((r) => r.showName))].map((name, i) => ({ id: `00000000-0000-0000-0000-00000000000${i}`, name, performances: rows.filter((r) => r.showName === name).length }));
const performances = rows.map(({ line, ...r }) => ({ ...r, id: `p${line}`, showId: shows.find((s) => s.name === r.showName)!.id, createdAt: "2026-01-01" }));

export default function Preview() {
  return (
    <main className="container mx-auto max-w-7xl space-y-8 px-4 pt-24 pb-20">
      <BorderoNav />
      <PerformanceList shows={shows} performances={performances} />
      <BorderoAnalysis shows={shows} performances={performances} />
    </main>
  );
}
