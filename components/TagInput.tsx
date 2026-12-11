"use client";

import * as React from "react";
import { X, Plus, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { TagBadge } from "./TagColors";
import { toast } from "sonner";

interface TagInputProps {
  initialTags: string[];
  allAvailableTags: string[];
  /** Saves the whole list; the tags roll back when it fails. */
  onSave: (tags: string[]) => Promise<{ ok: boolean; error?: string }>;
}

export function TagInput({ initialTags, allAvailableTags, onSave }: TagInputProps) {
  const [tags, setTags] = React.useState<string[]>(initialTags || []);
  const [open, setOpen] = React.useState(false);
  const [inputValue, setInputValue] = React.useState("");

  const handleAddTag = async (tag: string) => {
    const trimmedTag = tag.trim();
    if (!trimmedTag || tags.includes(trimmedTag)) return;

    const newTags = [...tags, trimmedTag];
    setTags(newTags);
    setInputValue("");
    setOpen(false);

    const result = await onSave(newTags).catch(() => null);
    if (!result?.ok) {
      toast.error(result?.error ?? "Erro ao atualizar etiquetas.");
      setTags(tags); // Rollback
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    const newTags = tags.filter((t) => t !== tagToRemove);
    setTags(newTags);

    const result = await onSave(newTags).catch(() => null);
    if (!result?.ok) {
      toast.error(result?.error ?? "Erro ao remover etiqueta.");
      setTags(tags); // Rollback
    }
  };

  return (
    <div className="flex flex-wrap gap-2 items-center">
      {tags.map((tag) => (
        <TagBadge key={tag} tag={tag} variant="secondary" className="px-2 py-1 gap-1 pointer-events-auto">
          {tag}
          {/* Hidden until the tag is hovered, so it isn't clicked by accident; always shown on touch screens */}
          <button
            type="button"
            aria-label={`Remover etiqueta ${tag}`}
            onClick={() => handleRemoveTag(tag)}
            className="hover:bg-muted rounded-full p-0.5 transition-opacity opacity-0 group-hover/badge:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
          >
            <X className="w-3 h-3" />
          </button>
        </TagBadge>
      ))}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="h-8 border-dashed border-border text-muted-foreground hover:text-foreground"
          >
            <Plus className="w-4 h-4 mr-1" />
            Adicionar Etiqueta
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[200px] p-0" align="start">
          <Command>
            <CommandInput 
              placeholder="Pesquisar etiqueta..." 
              value={inputValue}
              onValueChange={setInputValue}
              onKeyDown={(e) => {
                if (e.key === "Enter" && inputValue) {
                  handleAddTag(inputValue);
                }
              }}
            />
            <CommandList>
              <CommandEmpty>
                <div 
                  className="p-2 cursor-pointer hover:bg-muted flex items-center justify-between text-sm"
                  onClick={() => handleAddTag(inputValue)}
                >
                  Criar &quot;{inputValue}&quot;
                  <Plus className="w-3 h-3 text-muted-foreground" />
                </div>
              </CommandEmpty>
              <CommandGroup>
                {(allAvailableTags || [])
                  .filter((tag) => !(tags || []).includes(tag))
                  .map((tag) => (
                    <CommandItem
                      key={tag}
                      value={tag}
                      onSelect={() => handleAddTag(tag)}
                    >
                      <Check
                        className={cn(
                          "mr-2 h-4 w-4",
                          (tags || []).includes(tag) ? "opacity-100" : "opacity-0"
                        )}
                      />
                      {tag}
                    </CommandItem>
                  ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
