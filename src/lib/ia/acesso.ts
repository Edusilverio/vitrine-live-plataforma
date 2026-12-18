import type { Usuario } from "@/lib/auth/usuarios";
import { DEMO } from "@/lib/demo/modo";

// Relatórios com IA: por enquanto só o root (acesso principal do servidor). Para liberar a mais alguém no futuro,
// IA_EMAILS="a@x.com,b@x.com" (sem tela de permissão de propósito, enquanto é piloto).
export function podeUsarIA(u: Pick<Usuario, "acessos" | "email">) {
  if (DEMO && !process.env.IA_PROJETO) return false; // a IA usa o Vertex AI: precisa de um projeto GCP
  if (u.acessos.root) return true;
  const extra = (process.env.IA_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return extra.includes(u.email.toLowerCase());
}
