import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { GraduationCap, ArrowUpRight, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Prefs, useTr } from "@/features/edutek/prefs";
import { useEduTek } from "@/features/edutek/store";
import {
  roleNames,
  pageHead,
  roles,
  isRole,
  demoAccounts,
  type Role,
} from "@/features/edutek/domain";
import { login, roleFromApi, setToken, ApiError } from "@/lib/api";

export const Route = createFileRoute("/connexion")({
  validateSearch: (s: Record<string, unknown>): { espace?: Role | undefined } => ({
    espace: typeof s["espace"] === "string" && isRole(s["espace"]) ? s["espace"] : undefined,
  }),
  head: () => pageHead("Connexion aux espaces pédagogiques"),
  component: Connection,
});

function Connection() {
  const tr = useTr();
  const s = useEduTek();
  const navigate = useNavigate();
  const { espace } = Route.useSearch();
  const [role, setRole] = useState<Role>(espace ?? "enseignant");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const demo = demoAccounts.find((a) => a.role === role)!;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const u = await login(email.trim().toLowerCase(), password);
      const r = roleFromApi(u.role);
      if (r !== role) {
        setToken(null);
        setError(`Ce compte n’a pas accès à l’espace ${roleNames[role]}.`);
        return;
      }
      s.setUser({ id: String(u.id), email: u.email, role: r, name: `${u.prenom} ${u.nom}` });
      s.setRole(r);
      navigate({ to: "/$role", params: { role: r } });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Serveur injoignable. Vérifiez que le backend est lancé.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-muted px-5">
      <div className="w-full max-w-md py-12">
        <Prefs />
        <GraduationCap size={48} className="mb-5 text-primary" />
        <h1 className="text-4xl font-semibold">
          EduTek<span className="text-primary">.</span>
        </h1>
        <p className="mb-8 mt-3 text-muted-foreground">{tr("Connectez-vous à votre espace", "Sign in to your space")}</p>
        <div className="mb-6 grid grid-cols-3 gap-1 rounded-lg bg-card p-1" role="tablist">
          {roles.map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={role === r}
              onClick={() => {
                setRole(r);
                setError("");
              }}
              className={`rounded-md px-2 py-2 text-xs font-semibold ${role === r ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              {roleNames[r]}
            </button>
          ))}
        </div>
        <form className="space-y-4" onSubmit={submit}>
          <label className="grid gap-2 text-sm">
            {tr("Adresse e-mail", "Email address")}
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
            />
          </label>
          <label className="grid gap-2 text-sm">
            {tr("Mot de passe", "Password")}
            <Input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          <Link to="/mot-de-passe" search={{ token: undefined }} className="block text-sm underline">
            {tr("Mot de passe oublié ?", "Forgot password?")}
          </Link>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button className="w-full" type="submit" disabled={loading}>
            {loading ? "Connexion…" : `Se connecter — ${roleNames[role]}`}
            <ArrowUpRight />
          </Button>
        </form>
        <button
          type="button"
          onClick={() => {
            setEmail(demo.email);
            setPassword(demo.password);
          }}
          className="mt-6 flex w-full items-start gap-3 rounded-lg border bg-card p-3 text-start text-xs"
        >
          <KeyRound size={16} className="mt-0.5 text-primary" />
          <span>
            <b>Compte de démonstration ({roleNames[role]})</b>
            <br />
            {demo.email} · {demo.password}
            <br />
            <span className="text-muted-foreground">Cliquer pour remplir</span>
          </span>
        </button>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Connecté au backend EduTek (API Symfony)
        </p>
      </div>
    </main>
  );
}
