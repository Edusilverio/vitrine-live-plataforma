import { redirect } from "next/navigation";

type SP = Promise<Record<string, string | string[] | undefined>>;

/** Endereço antigo do relatório (antes "Por shopping"): redireciona para /carteira mantendo os filtros. */
export default async function Antigo({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of [v].flat()) if (x !== undefined) q.append(k, x);
  redirect(`/carteira${q.size ? `?${q}` : ""}`);
}
