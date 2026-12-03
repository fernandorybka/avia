import { notFound } from "next/navigation";
import { TemplateForm } from "@/components/TemplateForm";
import { FavoriteButton } from "@/components/favorites/FavoriteButton";
import { connection } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getTemplateWithDetails } from "@/services/template-services";

export default async function ModeloPage({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { userId } = await auth();

  if (!userId) {
    notFound();
  }

  const { slug } = await params;

  const result = await getTemplateWithDetails(slug, userId);

  if (!result) {
    notFound();
  }

  const { template, placeholders, pastGenerations, groupOrder } = result;

  return (
    <div className="min-h-screen pb-20">
      <main className="container mx-auto px-4 pt-28">
        <TemplateForm 
          templateId={template.id} 
          templateName={template.name} 
          placeholders={placeholders} 
          pastGenerations={pastGenerations}
          groupOrder={groupOrder}
          titleAction={<FavoriteButton kind="template" targetId={template.id} />}
        />
      </main>
    </div>
  );
}
