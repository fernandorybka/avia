import { db } from "@/db";
import { documentGenerations, documentGenerationValues } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import { Users } from "lucide-react";
import { connection } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { CadastrosViewer } from "@/components/CadastrosViewer";

import { unstable_cache } from "next/cache";
import { decryptFieldValue } from "@/lib/field-encryption";
import { fetchGroupOrder } from "@/services/template-services";

export default async function CadastrosPage() {
  await connection();
  const { userId } = await auth();

  if (!userId) {
    redirect("/sign-in");
  }

  const getCachedData = unstable_cache(
    async (uid: string) => {
      const [generations, groupOrder] = await Promise.all([
        db
          .select({
            id: documentGenerations.id,
            name: documentGenerations.name,
            groupName: documentGenerations.groupName,
            createdAt: documentGenerations.createdAt,
          })
          .from(documentGenerations)
          .where(eq(documentGenerations.userId, uid))
          .orderBy(documentGenerations.name),
        fetchGroupOrder(uid),
      ]);

      const generationIds = generations.map(g => g.id);
      
      let values: { id: string, generationId: string, fieldKey: string, fieldValue: string }[] = [];
      if (generationIds.length > 0) {
        values = await db
          .select({
            id: documentGenerationValues.id,
            generationId: documentGenerationValues.generationId,
            fieldKey: documentGenerationValues.fieldKey,
            fieldValue: documentGenerationValues.fieldValue,
          })
          .from(documentGenerationValues)
          .where(inArray(documentGenerationValues.generationId, generationIds))
          .orderBy(documentGenerationValues.fieldKey);
      }

      const groupedValues = values.reduce((acc, curr) => {
        if (!acc[curr.generationId]) acc[curr.generationId] = [];
        acc[curr.generationId].push({
          ...curr,
          fieldValue: decryptFieldValue(curr.fieldValue),
        });
        return acc;
      }, {} as Record<string, typeof values>);

      return { generations, groupedValues, groupOrder };
    },
    [`cadastros-${userId}`],
    { tags: [`cadastros-${userId}`] }
  );

  const { generations, groupedValues, groupOrder } = await getCachedData(userId);

  return (
    <div className="min-h-screen pb-20">
      <main className="container mx-auto px-4 pt-28">
        <div className="max-w-6xl mx-auto space-y-8">
          <CadastrosViewer
            generations={generations}
            groupedValues={groupedValues}
            groupOrder={groupOrder}
            heading={
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary shrink-0">
                  <Users className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h1 className="text-3xl font-bold tracking-tight text-foreground">
                    Pessoas
                  </h1>
                  <p className="text-muted-foreground">
                    Dados de pessoas físicas e jurídicas, para não digitar de novo a cada documento.
                  </p>
                </div>
              </div>
            }
          />
        </div>
      </main>
    </div>
  );
}
