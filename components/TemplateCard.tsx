"use client";

import * as React from "react";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { FileText, ArrowRight, Trash2, Calendar } from "lucide-react";
import { TagInput } from "./TagInput";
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
}

export function TemplateCard({ template, allAvailableTags, onDelete }: TemplateCardProps) {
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

  return (
    <Link href={`/documentos/${template.slug}`} className="block h-full">
      <Card 
        className="group cursor-pointer hover:shadow-lg hover:border-primary/50 hover:bg-accent/5 transition-all border-border overflow-hidden flex flex-col relative h-full"
      >
        <CardHeader className="pb-3 relative">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-colors">
              <FileText className="w-5 h-5" />
            </div>
            
            <div onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="text-muted-foreground/50 hover:text-destructive hover:bg-destructive/10 transition-colors opacity-0 group-hover:opacity-100"
                    disabled={isDeleting}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Excluir modelo?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Tem certeza que deseja excluir o modelo <strong>{template.name}</strong>? 
                      Esta ação não pode ser desfeita e removerá permanentemente o arquivo e seus dados.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel onClick={(e) => e.stopPropagation()}>Cancelar</AlertDialogCancel>
                    <AlertDialogAction 
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete();
                      }} 
                      variant="destructive"
                    >
                      {isDeleting ? "Excluindo..." : "Sim, excluir"}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
          
          <CardTitle className="pt-2 flex items-center justify-between">
            {template.name}
            <ArrowRight className="w-4 h-4 text-primary opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
          </CardTitle>
          <CardDescription className="flex items-center gap-1.5">
            <Calendar className="w-3 h-3" />
            Criado em {new Date(template.createdAt).toLocaleDateString("pt-BR")}
          </CardDescription>
        </CardHeader>
        
        <CardContent className="flex-grow" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
          <TagInput 
            templateId={template.id} 
            initialTags={template.tags} 
            allAvailableTags={allAvailableTags}
          />
        </CardContent>
      </Card>
    </Link>
  );
}
