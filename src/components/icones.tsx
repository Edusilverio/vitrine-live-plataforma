// Ícones de traço (24×24), no estilo do layout de referência.
type P = { className?: string };
const base = (d: React.ReactNode, className = "size-[18px]") => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    {d}
  </svg>
);
export const IconeVisao = ({ className }: P) => base(<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>, className);
export const IconeCreators = ({ className }: P) => base(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></>, className);
export const IconeLive = ({ className }: P) => base(<><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="m10 9.5 5 2.5-5 2.5z" /></>, className);
export const IconeLoja = ({ className }: P) => base(<><path d="M4 9h16l-1.2 10.2a2 2 0 0 1-2 1.8H7.2a2 2 0 0 1-2-1.8z" /><path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2" /></>, className);
export const IconeLivro = ({ className }: P) => base(<><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" /></>, className);
export const IconeClientes = ({ className }: P) => base(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M8 14h4" /></>, className);
export const IconeUsuarios = ({ className }: P) => base(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>, className);
export const IconeSair = ({ className }: P) => base(<><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="m10 17-5-5 5-5M5 12h11" /></>, className);
export const IconeCalendario = ({ className }: P) => base(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>, className);
export const IconeFunil = ({ className }: P) => base(<><path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" /></>, className);
export const IconeOlho = ({ className }: P) => base(<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>, className);
export const IconeRelogio = ({ className }: P) => base(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>, className);
export const IconeSeta = ({ className }: P) => base(<><path d="m6 9 6 6 6-6" /></>, className);
export const IconeMenu = ({ className }: P) => base(<><path d="M4 7h16M4 12h16M4 17h16" /></>, className);
export const IconeFechar = ({ className }: P) => base(<><path d="M6 6l12 12M18 6 6 18" /></>, className);
export const IconeAlvo = ({ className }: P) => base(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>, className);
export const IconeCaixa = ({ className }: P) => base(<><path d="m3 7.5 9-4.5 9 4.5v9L12 21l-9-4.5z" /><path d="m3 7.5 9 4.5 9-4.5M12 12v9" /></>, className);
export const IconeSol = ({ className }: P) => base(<><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" /></>, className);
export const IconeLua = ({ className }: P) => base(<><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></>, className);
export const IconePredio = ({ className }: P) => base(<><path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" /><path d="M16 9h2a2 2 0 0 1 2 2v10M2.5 21h19M8 7h4M8 11h4M8 15h4" /></>, className);
export const IconeBaixar = ({ className }: P) => base(<><path d="M12 4v11M7 10.5l5 5 5-5M4.5 19.5h15" /></>, className);
