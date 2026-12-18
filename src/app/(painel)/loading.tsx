export default function Carregando() {
  const bloco = "animate-pulse rounded-2xl bg-grade/70";
  return (
    <div className="mx-auto max-w-[1440px] space-y-6" aria-busy="true" aria-label="Carregando">
      <div className={bloco + " h-12 w-72"} />
      <div className={bloco + " h-10 w-[520px] max-w-full"} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => <div key={i} className={bloco + " h-32"} />)}
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className={bloco + " h-96 xl:col-span-2"} />
        <div className={bloco + " h-96"} />
      </div>
    </div>
  );
}
