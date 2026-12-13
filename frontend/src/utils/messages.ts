import { ApiError } from '../api/client';

// French messages for the error codes returned by the API.
const MESSAGES: Record<string, string> = {
  EMAIL_TAKEN: 'Un compte existe déjà avec cette adresse e-mail.',
  UNAUTHORIZED: 'Identifiants incorrects.',
  WRONG_PASSWORD: 'Le mot de passe actuel est incorrect.',
  NAME_TAKEN: 'Un élément portant ce nom existe déjà ici.',
  INVALID_NAME: 'Nom invalide.',
  INVALID_MOVE: 'Impossible de déplacer un dossier dans lui-même ou dans un de ses sous-dossiers.',
  QUOTA_EXCEEDED: 'Espace de stockage insuffisant.',
  TOO_MANY_REQUESTS: 'Trop de tentatives, réessayez dans quelques minutes.',
  LAST_LOGIN_METHOD: "Définissez d'abord un mot de passe : c'est votre seul moyen de connexion.",
  PARENT_TRASHED: 'Restaurez plutôt le dossier parent.',
  NETWORK_ERROR: 'Erreur réseau.',
  // OAuth redirects (?error=...)
  oauth_denied: 'Connexion GitHub annulée.',
  oauth_state: 'La session de connexion GitHub a expiré, réessayez.',
  oauth_failed: 'La connexion avec GitHub a échoué.',
  oauth_provider_error: 'GitHub ne répond pas, réessayez plus tard.',
  oauth_no_email: "Votre compte GitHub n'a pas d'adresse e-mail vérifiée.",
  oauth_already_linked: 'Ce compte GitHub est déjà lié à un autre utilisateur.',
  oauth_email_in_use:
    'Un compte SUPCloud utilise déjà cette adresse e-mail. Connectez-vous avec votre mot de passe, puis liez GitHub depuis les Paramètres.',
  session_expired: 'Votre session a expiré, reconnectez-vous.',
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'VALIDATION_ERROR') return `Données invalides : ${err.message}`;
    return MESSAGES[err.code] ?? err.message;
  }
  return err instanceof Error ? err.message : 'Une erreur est survenue.';
}

export const oauthErrorMessage = (code: string) => MESSAGES[code] ?? 'La connexion a échoué.';
