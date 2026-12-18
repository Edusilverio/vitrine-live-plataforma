/** "Base atualizada em ...", no horário de Brasília. */
export function Atualizacao({ atualizadoEm }: { atualizadoEm: string | null }) {
  if (!atualizadoEm) return null;
  const d = new Date(atualizadoEm.replace(" ", "T").replace(/(\+00)?$/, "").concat(atualizadoEm.endsWith("Z") ? "" : "Z"));
  const txt = isNaN(d.getTime())
    ? atualizadoEm
    : new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d);
  return (
    <div className="flex items-center gap-2 rounded-full border border-borda bg-superficie px-3 py-1.5 text-xs text-tinta-2">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-livestream opacity-60" />
        <span className="relative inline-flex size-2 rounded-full bg-livestream-600" />
      </span>
      Base atualizada em <span className="num font-medium text-tinta">{txt}</span>
    </div>
  );
}
