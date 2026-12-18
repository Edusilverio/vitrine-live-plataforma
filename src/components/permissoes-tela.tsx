"use client";

import { createContext, useContext } from "react";

// O que a tela precisa saber das permissões de quem está logado (o servidor confere de novo em cada ação).
export type PermissoesTela = { exportar: boolean };

const Contexto = createContext<PermissoesTela>({ exportar: true });

export function ProvedorPermissoes({ valor, children }: { valor: PermissoesTela; children: React.ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const usePermissoesTela = () => useContext(Contexto);
