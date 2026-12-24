import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { Prefs, useTr } from "@/features/edutek/prefs";

export const Route = createFileRoute("/mot-de-passe")({
  validateSearch: (s: Record<string, unknown>): { token?: string | undefined } => ({
    token: typeof s["token"] === "string" ? s["token"] : undefined,
  }),
  component: Page,
});

function Page() {
  const tr = useTr();
  const { token } = Route.useSearch();
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api<{ devLink?: string }>(`/api/password/${token ? "reset" : "forgot"}`, {
        method: "POST",
        body: JSON.stringify(token ? { token, password: value } : { email: value }),
      });
      // en développement : ouvrir directement l’écran du lien reçu par e-mail
      if (res.devLink) return window.location.assign(res.devLink);
      setMessage(token
        ? tr("Mot de passe modifié. Connectez-vous.", "Password changed. You can sign in.")
        : tr("Si ce compte existe, un lien a été envoyé.", "If this account exists, a link was sent."));
    } catch (err) {
      setMessage((err as Error).message);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-muted px-5">
      <form onSubmit={submit} className="w-full max-w-md space-y-4">
        <Prefs />
        <h1 className="text-2xl font-semibold">
          {token ? tr("Nouveau mot de passe", "New password") : tr("Mot de passe oublié", "Forgot password")}
        </h1>
        <label className="grid gap-2 text-sm">
          {token ? tr("Mot de passe (8 caractères minimum)", "Password (8 characters minimum)") : tr("Adresse e-mail", "Email address")}
          <Input required type={token ? "password" : "email"} minLength={token ? 8 : undefined}
            value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <Button type="submit" className="w-full">
          {token ? tr("Enregistrer", "Save") : tr("Envoyer le lien", "Send link")}
        </Button>
        <p role="status" className="text-sm">{message}</p>
        <Link to="/connexion" search={{ espace: undefined }} className="text-sm underline">
          {tr("Retour à la connexion", "Back to sign in")}
        </Link>
      </form>
    </main>
  );
}
