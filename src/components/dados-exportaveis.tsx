"use client";

import { useEffect, useId } from "react";
import { registrar, remover, type TabelaExport } from "@/lib/exportar";

/** Registra uma tabela para a exportação (xlsx/Sheets). Devolve o atributo do marcador, para manter a ordem da página. */
export function useExportar(t: TabelaExport | null) {
  const id = useId();
  useEffect(() => {
    if (!t) return;
    registrar(id, t);
    return () => remover(id);
  }, [id, t]);
  return t ? { "data-exportar": id } : {};
}

/** Para páginas de servidor: dados que não estão numa TabelaDados (blocos montados com divs, gráficos...). */
export function DadosExportaveis(t: TabelaExport) {
  const attr = useExportar(t);
  return <div hidden {...attr} data-exportar-titulo={t.titulo} />;
}
