"use client";

import { useUser } from "@clerk/nextjs";

// Name comes from Clerk on the client: on the server it would cost a ~1 s Clerk API call
export function Greeting() {
  const { user } = useUser();
  const name = user?.firstName?.trim();

  return (
    <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
      {name ? `Olá, ${name}!` : "Olá!"}
    </h2>
  );
}
