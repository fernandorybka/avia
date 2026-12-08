import { GENERIC_ACTION_ERROR, UserFacingError } from "@/lib/action-result";

/*
 * Errors of the /admin/modelos-prontos forms that post straight to a server action (no client
 * code to receive a result). The action redirects back with ?error=<code> and the page shows
 * the message for that code: only these fixed texts can appear, never text taken from the URL.
 */
export const PREPARED_TEMPLATE_FORM_ERRORS = {
  "invalid-id": "Registro inválido. Recarregue a página e tente de novo.",
  "not-found": "Modelo não encontrado. Ele pode ter sido excluído.",
  "category-not-found": "Categoria não encontrada. Ela pode ter sido excluída.",
  "invalid-category": "Categoria inválida. Informe ao menos um nível.",
  "invalid-operation": "Operação em lote inválida.",
  "empty-name": "O nome do modelo não pode ficar vazio.",
  "access-denied": "Você não tem acesso a isso.",
  unexpected: GENERIC_ACTION_ERROR,
} as const;

export type PreparedTemplateFormErrorCode = keyof typeof PREPARED_TEMPLATE_FORM_ERRORS;

export class PreparedTemplateFormError extends UserFacingError {
  constructor(readonly code: PreparedTemplateFormErrorCode) {
    super(PREPARED_TEMPLATE_FORM_ERRORS[code]);
  }
}

/** Message for ?error=<code>, or null when the code is missing or unknown. */
export function preparedTemplateFormErrorMessage(code: unknown): string | null {
  return typeof code === "string" && Object.hasOwn(PREPARED_TEMPLATE_FORM_ERRORS, code)
    ? PREPARED_TEMPLATE_FORM_ERRORS[code as PreparedTemplateFormErrorCode]
    : null;
}
