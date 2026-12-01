"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { UserPlus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROLE_LABELS, ROLE_NAMES, isRole, type Role } from "@/lib/permissions";
import { grantRoleAction, revokeRoleAction } from "@/services/user-role-actions";

export type UserRow = { email: string; roles: string[]; envAdmin: boolean };

function RoleSelect({
  value,
  onChange,
  exclude = [],
  placeholder,
  disabled,
}: {
  value?: Role;
  onChange: (role: Role) => void;
  exclude?: string[];
  placeholder: string;
  disabled?: boolean;
}) {
  const options = ROLE_NAMES.filter((role) => !exclude.includes(role));
  if (options.length === 0) return null;

  return (
    <Select value={value ?? ""} onValueChange={(next) => isRole(next) && onChange(next)} disabled={disabled}>
      <SelectTrigger className="w-52">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((role) => (
          <SelectItem key={role} value={role}>
            <span className="flex flex-col">
              <span>{ROLE_LABELS[role].label}</span>
              <span className="text-xs text-muted-foreground">{ROLE_LABELS[role].description}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function UserRolesEditor({ users }: { users: UserRow[] }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role | undefined>();
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>, success?: string) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) toast.error(result.error);
      else if (success) toast.success(success);
    });

  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!role) return;
          const target = email.trim();
          startTransition(async () => {
            const result = await grantRoleAction(target, role);
            if (result.ok) {
              toast.success(`${target}: ${ROLE_LABELS[role].label}`);
              setEmail("");
            } else {
              toast.error(result.error);
            }
          });
        }}
      >
        <Input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="email@exemplo.com"
          autoComplete="off"
          required
          className="min-w-56 flex-1"
        />
        <RoleSelect value={role} onChange={setRole} placeholder="Escolha o papel" />
        <Button type="submit" disabled={pending || !email.trim() || !role}>
          <UserPlus />
          Adicionar
        </Button>
      </form>

      {users.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          Ninguém com papel ainda.
        </p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          {users.map((user) => (
            <li key={user.email} className="flex flex-wrap items-center gap-2 px-4 py-3">
              <span className="min-w-0 flex-1 truncate text-foreground">{user.email}</span>

              {user.envAdmin && (
                <Badge variant="secondary" title="Definido na variável ADMIN_EMAILS; só muda no servidor">
                  Admin (ADMIN_EMAILS)
                </Badge>
              )}

              {user.roles.map((held) => (
                <Badge key={held} variant="outline" className="gap-1 pr-1">
                  {isRole(held) ? ROLE_LABELS[held].label : held}
                  <button
                    type="button"
                    aria-label={`Remover papel ${held} de ${user.email}`}
                    disabled={pending}
                    className="rounded-sm p-0.5 text-muted-foreground hover:text-destructive"
                    onClick={() => run(() => revokeRoleAction(user.email, held))}
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}

              <RoleSelect
                exclude={user.roles}
                placeholder="+ papel"
                disabled={pending}
                onChange={(next) => run(() => grantRoleAction(user.email, next))}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
