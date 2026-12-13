import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { authApi, usersApi } from '../api/endpoints';
import { useAuth } from '../auth/AuthContext';
import { ConfirmDialog } from '../components/Dialogs';
import { useToast } from '../components/Toasts';
import { formatBytes, formatDate } from '../utils/format';
import { errorMessage, oauthErrorMessage } from '../utils/messages';
import { GithubIcon } from './AuthPages';

function ProfileCard() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user?.name ?? '');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setUser(await usersApi.updateName(name));
      toast('success', 'Profil mis à jour');
    } catch (err) {
      toast('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h2>Profil</h2>
      <p className="muted">Adresse e-mail : {user?.email}</p>
      <form className="form" onSubmit={submit}>
        <label>
          Nom affiché
          <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div>
          <button className="btn btn-primary" disabled={busy || !name.trim() || name === user?.name}>
            Enregistrer
          </button>
        </div>
      </form>
    </section>
  );
}

function PasswordCard() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const hasPassword = user?.hasPassword ?? false;

  const update = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [field]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.next !== form.confirm) {
      setError('Les nouveaux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    try {
      await usersApi.changePassword(hasPassword ? form.current : undefined, form.next);
      setForm({ current: '', next: '', confirm: '' });
      toast('success', hasPassword ? 'Mot de passe modifié' : 'Mot de passe défini');
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h2>{hasPassword ? 'Changer le mot de passe' : 'Définir un mot de passe'}</h2>
      <p className="muted">
        {hasPassword
          ? 'Vos autres sessions seront déconnectées après le changement.'
          : 'Votre compte utilise uniquement GitHub. Un mot de passe vous permet aussi de vous connecter avec votre e-mail.'}
      </p>
      <form className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        {hasPassword && (
          <label>
            Mot de passe actuel
            <input type="password" autoComplete="current-password" required value={form.current} onChange={update('current')} />
          </label>
        )}
        <label>
          <span>
            Nouveau mot de passe <span className="muted">(8 caractères minimum)</span>
          </span>
          <input type="password" autoComplete="new-password" required minLength={8} value={form.next} onChange={update('next')} />
        </label>
        <label>
          Confirmer le nouveau mot de passe
          <input type="password" autoComplete="new-password" required minLength={8} value={form.confirm} onChange={update('confirm')} />
        </label>
        <div>
          <button className="btn btn-primary" disabled={busy}>
            {hasPassword ? 'Changer le mot de passe' : 'Définir le mot de passe'}
          </button>
        </div>
      </form>
    </section>
  );
}

function ConnectionsCard() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const github = user?.connections.find((c) => c.provider === 'github');
  const githubAvailable = user?.availableProviders.includes('github');

  const unlink = async () => {
    try {
      await authApi.unlinkGithub();
      toast('success', 'Compte GitHub dissocié');
      await refresh();
    } catch (err) {
      toast('error', errorMessage(err));
      throw err;
    }
  };

  return (
    <section className="card">
      <h2>Connexions</h2>
      <p className="muted">Services tiers (OAuth2) utilisables pour vous connecter à SUPCloud.</p>
      <div className="connection">
        <GithubIcon size={28} />
        <div className="connection-info">
          <strong>GitHub</strong>
          <span className="muted">
            {github
              ? `Connecté en tant que ${github.login ?? 'utilisateur GitHub'} depuis le ${formatDate(github.createdAt)}`
              : githubAvailable
                ? 'Non connecté'
                : "Non configuré sur ce serveur (voir le guide de déploiement)"}
          </span>
        </div>
        {github ? (
          <button className="btn" onClick={() => setConfirmUnlink(true)}>
            Dissocier
          </button>
        ) : (
          githubAvailable && (
            <a className="btn btn-github" href={authApi.githubLinkUrl}>
              Associer
            </a>
          )
        )}
      </div>
      {confirmUnlink && (
        <ConfirmDialog
          title="Dissocier GitHub"
          message="Vous ne pourrez plus vous connecter avec GitHub tant que vous ne l'aurez pas associé à nouveau."
          confirmLabel="Dissocier"
          danger
          onConfirm={unlink}
          onClose={() => setConfirmUnlink(false)}
        />
      )}
    </section>
  );
}

function StorageCard() {
  const { user } = useAuth();
  if (!user) return null;
  const { usedBytes, quotaBytes, remainingBytes } = user.storage;
  const percent = quotaBytes ? ((usedBytes / quotaBytes) * 100).toFixed(1) : '0';
  return (
    <section className="card">
      <h2>Stockage</h2>
      <div className="stat-grid">
        <div className="stat">
          <strong>{formatBytes(usedBytes)}</strong>
          <span>utilisés ({percent} %)</span>
        </div>
        <div className="stat">
          <strong>{formatBytes(remainingBytes)}</strong>
          <span>disponibles</span>
        </div>
        <div className="stat">
          <strong>{formatBytes(quotaBytes)}</strong>
          <span>quota total</span>
        </div>
      </div>
    </section>
  );
}

export function SettingsPage() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();

  // Result of the GitHub linking redirect (?linked=github or ?error=...).
  useEffect(() => {
    const error = params.get('error');
    if (params.get('linked') === 'github') toast('success', 'Compte GitHub associé');
    if (error) toast('error', oauthErrorMessage(error));
    if (error || params.has('linked')) setParams({}, { replace: true });
  }, [params, setParams, toast]);

  return (
    <>
      <div className="page-header">
        <h1>Paramètres</h1>
      </div>
      <div className="settings">
        <ProfileCard />
        <StorageCard />
        <PasswordCard />
        <ConnectionsCard />
      </div>
    </>
  );
}
