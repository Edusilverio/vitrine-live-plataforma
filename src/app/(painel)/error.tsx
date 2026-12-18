"use client";

export default function Erro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const credencial = /invalid_grant|invalid_rapt|Could not load the default credentials|reauth/i.test(error.message);
  return (
    <div className="mx-auto mt-16 max-w-xl rounded-2xl border border-borda bg-superficie p-8 text-center">
      <h1 className="text-xl font-semibold text-online">Não foi possível carregar os dados</h1>
      <p className="mt-2 text-sm text-tinta-2">
        {credencial
          ? "A credencial do BigQuery expirou ou não foi encontrada. Rode `gcloud auth application-default login` (ou configure a conta de serviço de leitura) e tente de novo."
          : "O BigQuery não respondeu como esperado. Tente de novo em instantes."}
      </p>
      {error.digest && <p className="mt-2 text-xs text-tinta-3">Código: {error.digest}</p>}
      <button type="button" onClick={reset} className="mt-6 rounded-lg bg-livestream px-4 py-2 font-semibold text-marca hover:bg-livestream-600">
        Tentar de novo
      </button>
    </div>
  );
}
