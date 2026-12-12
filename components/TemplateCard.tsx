"use client";

import * as React from "react";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { FileText, ArrowRight, Trash2, Calendar } from "lucide-react";
import { TagInput } from "./TagInput";
import { updateTemplateTags } from "@/services/tag-actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { deleteTemplateAction } from "@/services/document-actions";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

interface TemplateCardProps {
  template: {
    id: string;
    name: string;
    slug: string;
    tags: string[];
    createdAt: Date;
  };
  allAvailableTags: string[];
  onDelete?: (id: string) => void;
  /** Where the card opens; defaults to the model's page. A project passes one that fills the form for it. */
  href?: string;
}

export function TemplateCard({ template, allAvailableTags, onDelete, href: hrefOverride }: TemplateCardProps) {
  const [isDeleting, setIsDeleting] = React.useState(false);
  const router = useRouter();

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteTemplateAction(template.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Modelo removido com sucesso.");
      if (onDelete) {
        onDelete(template.id);
      } else {
        router.refresh();
      }
    } catch (error) {
      toast.error("Erro ao remover modelo.");
      console.error(error);
    } finally {
      setIsDeleting(false);
    }
  };

  const href = hrefOverride ?? `/documentos/${template.slug}`;

  // The title link stretches over the whole card (its ::after covers it), so a click anywhere opens
  // the model; the delete button, the tags and "Gerar documento" sit above it with relative z-10.
  return (
    <Card className="group relative cursor-pointer hover:shadow-lg hover:border-primary/50 hover:bg-accent/5 transition-all border-border overflow-hidden flex flex-col h-full has-[a[data-card-link]:focus-visible]:ring-3 has-[a[data-card-link]:focus-visible]:ring-ring/50">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-colors">
            <FileText className="w-5 h-5" />
          </div>

          <div className="relative z-10">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Excluir modelo ${template.name}`}
                  className="text-muted-foreground/50 hover:text-destructive hover:bg-destructive/10 transition-colors opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                  disabled={isDeleting}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Excluir modelo?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Tem certeza que deseja excluir o modelo <strong>{template.name}</strong>?
                    Esta ação não pode ser desfeita e removerá permanentemente o arquivo e seus dados.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete} variant="destructive">
                    {isDeleting ? "Excluindo..." : "Sim, excluir"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        <CardTitle className="pt-2">
          <Link
            href={href}
            data-card-link
            className="outline-none after:absolute after:inset-0 after:content-['']"
          >
            {template.name}
          </Link>
        </CardTitle>
        <CardDescription className="flex items-center gap-1.5">
          <Calendar className="w-3 h-3" />
          Criado em {new Date(template.createdAt).toLocaleDateString("pt-BR")}
        </CardDescription>
      </CardHeader>

      {/* Only the tags and their buttons catch clicks; the gaps between them still open the card */}
      <CardContent className="flex-grow relative z-10 pointer-events-none [&_button]:pointer-events-auto">
        <TagInput
          initialTags={template.tags}
          allAvailableTags={allAvailableTags}
          onSave={(tags) => updateTemplateTags(template.id, tags)}
        />
      </CardContent>

      <div className="px-4 relative z-10">
        <Button
          asChild
          size="sm"
          variant="outline"
          className="group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary"
        >
          <Link href={href} tabIndex={-1}>
            Gerar documento
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </div>
    </Card>
  );
}
