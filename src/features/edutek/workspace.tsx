import { sectionPaths } from './navigation';
import { Prefs } from './prefs';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { useState, useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BookOpen,
  LayoutDashboard,
  Users,
  ClipboardList,
  CircleHelp,
  UserCheck,
  ChartNoAxesColumn,
  CalendarDays,
  Megaphone,
  MessageSquare,
  FolderOpen,
  Settings,
  GraduationCap,
  ArrowUpRight,
  Search,
  Menu,
  Bell,
  LogOut,
  LockKeyhole,
  Building2,
  CreditCard,
  Award,
  Sparkles,
  Briefcase,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

import { useEduTek } from './store';
import {
  canAccess,
  type Role,
  type Section,
  roleNames,
  phaseTwo,
} from './domain';
import { toast } from 'sonner';
import { markAnnouncementRead, markMessageRead } from '@/lib/communications-api';

const nav = [
  { key: 'cours', icon: BookOpen },
  { key: 'classes', icon: Users },
  { key: 'devoirs', icon: ClipboardList },
  { key: 'quiz', icon: CircleHelp },
  { key: 'presences', icon: UserCheck },
  { key: 'notes', icon: ChartNoAxesColumn },
  { key: 'planning', icon: CalendarDays },
  { key: 'annonces', icon: Megaphone },
  { key: 'messages', icon: MessageSquare },
  { key: 'ressources', icon: FolderOpen },
  { key: 'utilisateurs', icon: Users },
  { key: 'organisation', icon: Building2 },
  { key: 'scolarite', icon: CreditCard },
  { key: 'certificats', icon: Award },
  { key: 'stages', icon: Briefcase },
  { key: 'statistiques', icon: ChartNoAxesColumn },
  { key: 'assistant', icon: Sparkles },
] as const;

export function Workspace({
  children,
  role: routeRole,
}: {
  children: ReactNode;
  role?: Role;
}) {
  const store = useEduTek();
  const role = routeRole ?? store.role;

  const { t, i18n } = useTranslation();

  const [menu, setMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [notifications, setNotifications] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  const courses = store.courses ?? [];
  const assignments = store.assignments ?? [];
  const announcements = store.announcements ?? [];

  // store.messages est un objet { contactId: Message[] } : on compte les messages non lus reçus.
  const messagesCount = Object.values(store.messages ?? {})
    .flat()
    .filter((message) => !message.mine && !message.read).length;

  const announcementsCount = announcements.filter((a) => !a.read).length;
  const unreadAnnouncements = announcements.filter((a) => !a.read);
  const unreadMessages = Object.entries(store.messages).flatMap(([contactId, items]) =>
    items.filter((m) => !m.mine && !m.read).map((m) => ({
      ...m,
      from: store.messageContacts.find((c) => c.id === contactId)?.name ?? 'Message',
    })),
  );
  const unreadCount = unreadAnnouncements.length + unreadMessages.length;
  async function markAllRead() {
    try {
      await Promise.all([
        ...unreadAnnouncements.map((a) => markAnnouncementRead(a.id)),
        ...unreadMessages.map((m) => markMessageRead(m.id)),
      ]);
      store.setAnnouncements((items) => items.map((a) => ({ ...a, read: true })));
      store.setMessages((threads) =>
        Object.fromEntries(Object.entries(threads).map(([id, items]) => [id, items.map((m) => ({ ...m, read: true }))])),
      );
      setNotifications(false);
      toast.success('Notifications marquées comme lues');
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  useEffect(() => {
    if (routeRole && routeRole !== store.role) {
      store.setRole(routeRole);
    }
  }, [routeRole]);

  useEffect(() => {
    if (store.ready && (!store.user || store.user.role !== role)) {
      navigate({
        to: '/connexion',
        search: { espace: role },
      });
    }
  }, [store.ready, store.user, role]);

  function logout() {
    store.setUser(null);
    setMenu(false);
    navigate({
      to: '/connexion',
      search: { espace: role },
    });
  }

  useEffect(() => {
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = i18n.language;
  }, [i18n.language]);

  const name =
    store.user?.name ??
    (role === 'etudiant'
      ? 'Sarah Ben Ali'
      : role === 'admin'
        ? 'Nour Haddad'
        : store.profile.name);

  const href = (section?: Section) =>
    section ? `/${role}/${section}` : `/${role}`;

  const navigation = (
    <>
      <Link
        to="/$role"
        params={{ role }}
        onClick={() => setMenu(false)}
        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold ${
          location.pathname === '/' || location.pathname === href()
            ? 'bg-primary text-primary-foreground'
            : 'text-muted-foreground hover:bg-secondary/40 hover:text-foreground'
        }`}
      >
        <LayoutDashboard size={18} />
        {t('overview')}
      </Link>

      {nav
        .filter((n) => canAccess(role, n.key) && !phaseTwo.includes(n.key))
        .map((n) => (
          <Link
            key={n.key}
            to={sectionPaths[n.key]}
            params={{ role }}
            onClick={() => setMenu(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
              location.pathname === href(n.key)
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-secondary/40 hover:text-foreground'
            }`}
          >
            <n.icon size={18} />
            {t(n.key)}

            {n.key === 'messages' && messagesCount > 0 && (
              <span className="ms-auto rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                {messagesCount}
              </span>
            )}

            {n.key === 'annonces' && announcementsCount > 0 && (
              <span className="ms-auto rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                {announcementsCount}
              </span>
            )}
          </Link>
        ))}

      <p className="px-3 pb-2 pt-5 text-[10px] font-bold text-muted-foreground">
        {t('later')}
      </p>

      {nav
        .filter((n) => canAccess(role, n.key) && phaseTwo.includes(n.key))
        .map((n) => (
          <Link
            key={n.key}
            to={sectionPaths[n.key]}
            params={{ role }}
            onClick={() => setMenu(false)}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground/70 hover:text-foreground"
          >
            <n.icon size={17} />
            {t(n.key)}
            <LockKeyhole size={12} className="ms-auto" />
          </Link>
        ))}
    </>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-[232px] flex-col border-e bg-muted/60 lg:flex">
        <Link
          to="/"
          className="flex h-[82px] items-center gap-2 px-7 font-display text-2xl font-bold"
        >
          <GraduationCap className="text-primary" size={29} />
          EduTek<span className="text-primary">.</span>
        </Link>

        <div className="mx-4 mb-5 flex items-center gap-3 rounded-lg border bg-card px-3 py-3">
          <span className="grid size-9 place-items-center rounded-md bg-secondary text-primary">
            <Building2 size={18} />
          </span>
          <div>
            <p className="text-xs font-semibold">Campus EduTek</p>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              Année 2026 — 2027
            </p>
          </div>
        </div>

        <p className="px-7 pb-3 text-[10px] font-semibold text-muted-foreground">
          {t('workspace')}
        </p>

        <nav
          className="workspace-nav flex-1 space-y-1 overflow-y-auto px-4 pb-5"
          aria-label="Navigation principale"
        >
          {navigation}
        </nav>

        <div className="border-t p-4">
          <Link
            to="/$role/parametres"
            params={{ role }}
            className="flex items-center gap-3 px-3 py-2 text-sm text-muted-foreground"
          >
            <Settings size={18} />
            {t('parametres')}
          </Link>

          <Button
            variant="ghost"
            className="mt-1 w-full justify-start text-muted-foreground"
            onClick={logout}
          >
            <LogOut />
            {t('logout')}
          </Button>

          <p className="mt-3 text-center text-[10px] text-muted-foreground">
            {t('sample')}
          </p>
        </div>
      </aside>

      <div className="lg:ms-[232px]">
        <header className="sticky top-0 z-20 flex h-[82px] items-center gap-4 border-b bg-card/95 px-5 backdrop-blur-md sm:px-8">
          <Link to="/" className="font-display text-xl font-bold lg:hidden">
            EduTek<span className="text-primary">.</span>
          </Link>

          <Button
            variant="ghost"
            className="hidden w-72 justify-start text-muted-foreground lg:flex"
            onClick={() => setSearchOpen(true)}
          >
            <Search />
            <span className="text-xs">{t('search')}</span>
          </Button>

          <div className="ms-auto flex items-center gap-2 sm:gap-4">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Rechercher"
              title="Rechercher"
              className="bg-secondary/30 lg:hidden"
              onClick={() => setSearchOpen(true)}
            >
              <Search />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              aria-label="Notifications"
              title="Notifications"
              className="relative hidden sm:inline-flex"
              onClick={() => setNotifications(true)}
            >
              <Bell />
              {unreadCount > 0 && <span className="absolute end-2 top-2 size-1.5 rounded-full bg-primary" />}
            </Button>

            <Prefs />

            <div className="hidden h-7 border-e sm:block" />

            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary">
              {name
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')}
            </span>

            <div className="hidden sm:block">
              <p className="text-xs font-semibold">{name}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {roleNames[role]}
              </p>
            </div>

            <Button
              size="icon"
              className="bg-panel-dark text-primary-foreground lg:hidden"
              aria-label="Menu"
              onClick={() => setMenu(true)}
            >
              <Menu />
            </Button>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-5 pb-12 pt-7 sm:px-8 lg:px-10">
          {children}
        </main>

        <footer className="mx-5 flex flex-wrap items-center justify-between gap-2 border-t py-5 text-[11px] text-muted-foreground sm:mx-8 lg:mx-10">
          <span>© 2026 EduTek · Campus numérique</span>
          <span>2026 — 2027 · {t('sample')}</span>
        </footer>
      </div>

      <Dialog open={menu} onOpenChange={setMenu}>
        <DialogContent className="max-h-[90vh] w-[calc(100%-32px)] overflow-y-auto">
          <DialogTitle>EduTek</DialogTitle>
          <DialogDescription>{roleNames[role]}</DialogDescription>

          <nav>{navigation}</nav>

          <Link
            to="/$role/parametres"
            params={{ role }}
            onClick={() => setMenu(false)}
          >
            Paramètres
          </Link>

          <Button variant="outline" onClick={logout}>
            Déconnexion
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="w-[calc(100%-32px)]">
          <DialogTitle>Rechercher dans votre espace</DialogTitle>
          <DialogDescription>Cours et devoirs</DialogDescription>

          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher…"
          />

          {courses
            .filter(
              (c) =>
                (role !== 'etudiant' || c.published) &&
                c.title.toLowerCase().includes(query.toLowerCase()),
            )
            .map((c) => (
              <Button
                key={c.id}
                variant="ghost"
                className="h-auto justify-start whitespace-normal"
                onClick={() => {
                  navigate({
                    to: '/$role/cours/$courseId',
                    params: { role, courseId: c.id },
                  });
                  setSearchOpen(false);
                }}
              >
                <BookOpen />
                {c.title}
                <ArrowUpRight className="ms-auto" />
              </Button>
            ))}

          {assignments
            .filter((a) => a.title.toLowerCase().includes(query.toLowerCase()))
            .map((a) => (
              <Button
                key={a.id}
                variant="ghost"
                className="h-auto justify-start whitespace-normal"
                onClick={() => {
                  navigate({
                    to: '/$role/devoirs',
                    params: { role },
                  });
                  setSearchOpen(false);
                }}
              >
                <ClipboardList />
                {a.title}
              </Button>
            ))}

          {query &&
            !courses.some((c) =>
              c.title.toLowerCase().includes(query.toLowerCase()),
            ) &&
            !assignments.some((a) =>
              a.title.toLowerCase().includes(query.toLowerCase()),
            ) && (
              <p className="py-4 text-sm text-muted-foreground">
                Aucun résultat.
              </p>
            )}
        </DialogContent>
      </Dialog>

      <Dialog open={notifications} onOpenChange={setNotifications}>
        <DialogContent className="max-h-[85vh] w-[calc(100%-32px)] overflow-y-auto">
          <DialogTitle>Notifications</DialogTitle>
          <DialogDescription>Messages et annonces non lus</DialogDescription>

          {unreadMessages.map((m) => (
            <div key={m.id} className="border-b py-3">
              <p className="font-semibold">Message · {m.from}</p>
              <p className="mt-1 text-sm text-muted-foreground">{m.text}</p>
            </div>
          ))}
          {unreadAnnouncements.map((a) => (
            <div key={a.id} className="border-b py-3">
              <p className="font-semibold">Annonce · {a.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{a.body}</p>
            </div>
          ))}

          {unreadCount === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">Aucune nouvelle notification.</p>
          ) : (
            <Button onClick={markAllRead}>Tout marquer comme lu</Button>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}