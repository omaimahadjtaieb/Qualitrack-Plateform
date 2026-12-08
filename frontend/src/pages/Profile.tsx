
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "../auth";
import { api, ApiError } from "../api";
import type { ProfileStats } from "../types";

// Adresse du backend qui stocke et fournit les photos.
const API_BASE_URL = "http://localhost:8000";

function getErrorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : "Une erreur inattendue est survenue.";
}

function Profile() {
  const { user, refreshUser } = useAuth();

  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  const [fullName, setFullName] = useState(user?.full_name || "");
  const [email, setEmail] = useState(user?.email || "");

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const [avatarError, setAvatarError] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const fileInput = useRef<HTMLInputElement>(null);

  // Charge les statistiques personnelles depuis le backend.
  useEffect(() => {
    api.getProfileStats()
      .then(setStats)
      .catch((error) => {
        setProfileError(getErrorMessage(error));
      })
      .finally(() => setLoadingStats(false));
  }, []);

  // Synchronise les champs lorsque le compte est actualisé.
  useEffect(() => {
    setFullName(user?.full_name || "");
    setEmail(user?.email || "");
  }, [user?.full_name, user?.email]);

  // Construit l'adresse complète de la photo depuis le backend.
  const avatarSrc = user?.avatar_url
    ? user.avatar_url.startsWith("http")
      ? user.avatar_url
      : `${API_BASE_URL}${user.avatar_url}`
    : null;

  // Enregistre les informations personnelles.
  async function handleProfileSubmit(event: FormEvent) {
    event.preventDefault();

    setSavingProfile(true);
    setProfileMessage("");
    setProfileError("");

    try {
      await api.updateProfile({
        full_name: fullName.trim(),
        email: email.trim(),
      });

      await refreshUser();

      setProfileMessage("Tes informations ont été mises à jour.");
    } catch (error) {
      setProfileError(getErrorMessage(error));
    } finally {
      setSavingProfile(false);
    }
  }

  // Vérifie le fichier avant de l'envoyer au backend.
  async function handleAvatarChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    setAvatarError("");

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(file.type)) {
      setAvatarError("Choisis une image JPG, PNG ou WebP.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setAvatarError("La photo ne doit pas dépasser 5 Mo.");
      event.target.value = "";
      return;
    }

    setUploadingAvatar(true);

    try {
      await api.updateAvatar(file);
      await refreshUser();
    } catch (error) {
      setAvatarError(getErrorMessage(error));
    } finally {
      setUploadingAvatar(false);
      event.target.value = "";
    }
  }

  // Vérifie les deux mots de passe avant l'envoi.
  async function handlePasswordSubmit(event: FormEvent) {
    event.preventDefault();

    setPasswordMessage("");
    setPasswordError("");

    if (newPassword.length < 8) {
      setPasswordError(
        "Le nouveau mot de passe doit contenir au moins 8 caractères."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError(
        "La confirmation du mot de passe ne correspond pas."
      );
      return;
    }

    setSavingPassword(true);

    try {
      const result = await api.updatePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });

      setPasswordMessage(result.message);

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      setPasswordError(getErrorMessage(error));
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="profile-page">
      <div className="profile-heading">
        <div>
          <span className="profile-eyebrow">ESPACE PERSONNEL</span>
          <h1>Mon profil<span>.</span></h1>
          <p>
            Gérez vos informations personnelles et consultez votre activité.
          </p>
        </div>

        <div className="profile-heading-mark">QT</div>
      </div>

      {/* Présentation du compte */}
      <section className="profile-hero">
        <div className="profile-avatar-area">
          <div className="profile-avatar">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt="Photo de profil"
                onError={() => {
                  setAvatarError(
                    "Impossible de charger la photo. Vérifie son accès sur le serveur."
                  );
                }}
              />
            ) : (
              <span>
                {(user?.full_name || "U").charAt(0).toUpperCase()}
              </span>
            )}
          </div>

          <button
            type="button"
            className="avatar-edit-button"
            onClick={() => fileInput.current?.click()}
            disabled={uploadingAvatar}
          >
            {uploadingAvatar ? "Envoi..." : "Modifier la photo"}
          </button>

          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={handleAvatarChange}
          />

          <small>JPG, PNG ou WebP · 5 Mo maximum</small>

          {avatarError && (
            <p className="profile-error">{avatarError}</p>
          )}
        </div>

        <div className="profile-hero-info">
          <span className="profile-eyebrow">COMPTE QUALITRACK</span>
          <h2>{user?.full_name || "Utilisateur"}</h2>
          <p>{user?.email}</p>

          <div className="profile-tags">
            <span className="profile-role">
              {user?.role === "admin" ? "Administrateur" : "Utilisateur"}
            </span>

            <span className="profile-active">
              <span />
              {user?.is_active ? "Compte actif" : "Compte inactif"}
            </span>
          </div>
        </div>

        <div className="profile-id">
          <span>IDENTIFIANT</span>
          <strong>QT-{String(user?.id || 0).padStart(4, "0")}</strong>
        </div>
      </section>

      {/* Statistiques personnelles */}
      <section className="profile-stats-section">
        <div className="profile-section-heading">
          <div>
            <span className="profile-eyebrow">VOTRE ACTIVITÉ</span>
            <h2>Vue d'ensemble</h2>
          </div>
          <span className="profile-section-note">Données personnelles</span>
        </div>

        <div className="profile-stats-grid">
          <div className="profile-stat-card">
            <span className="profile-stat-label">FICHIERS IMPORTÉS</span>
            <strong>{loadingStats ? "—" : stats?.total_files ?? 0}</strong>
            <span>Fichiers enregistrés</span>
          </div>

          <div className="profile-stat-card">
            <span className="profile-stat-label">ANALYSES</span>
            <strong>{loadingStats ? "—" : stats?.total_analyses ?? 0}</strong>
            <span>Analyses réalisées</span>
          </div>

          <div className="profile-stat-card">
            <span className="profile-stat-label">RAPPORTS</span>
            <strong>{loadingStats ? "—" : stats?.total_reports ?? 0}</strong>
            <span>Rapports générés</span>
          </div>

          <div className="profile-stat-card profile-quality-card">
            <span className="profile-stat-label">QUALITÉ MOYENNE</span>
            <strong>
              {loadingStats
                ? "—"
                : stats?.average_quality != null
                  ? `${stats.average_quality.toFixed(1)}%`
                  : "—"}
            </strong>
            <span>Score moyen des analyses</span>
          </div>
        </div>
      </section>

      {/* Formulaire de modification du profil */}
      <div className="profile-forms-grid">
        <section className="profile-panel">
          <div className="profile-panel-heading">
            <div className="profile-panel-icon">01</div>
            <div>
              <span className="profile-eyebrow">INFORMATIONS</span>
              <h2>Informations personnelles</h2>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit}>
            <label className="profile-label" htmlFor="profile-name">
              Nom complet
            </label>

            <input
              id="profile-name"
              className="profile-input"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              minLength={2}
              maxLength={255}
              required
            />

            <label className="profile-label" htmlFor="profile-email">
              Adresse e-mail
            </label>

            <input
              id="profile-email"
              className="profile-input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

            {profileMessage && (
              <p className="profile-success">{profileMessage}</p>
            )}

            {profileError && (
              <p className="profile-error">{profileError}</p>
            )}

            <button
              className="profile-submit"
              type="submit"
              disabled={savingProfile}
            >
              {savingProfile
                ? "Enregistrement..."
                : "Enregistrer les modifications"}
            </button>
          </form>
        </section>

        {/* Formulaire de changement de mot de passe */}
        <section className="profile-panel">
          <div className="profile-panel-heading">
            <div className="profile-panel-icon">02</div>
            <div>
              <span className="profile-eyebrow">SÉCURITÉ</span>
              <h2>Mot de passe</h2>
            </div>
          </div>

          <form onSubmit={handlePasswordSubmit}>
            <label className="profile-label" htmlFor="current-password">
              Mot de passe actuel
            </label>

            <input
              id="current-password"
              className="profile-input"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />

            <label className="profile-label" htmlFor="new-password">
              Nouveau mot de passe
            </label>

            <input
              id="new-password"
              className="profile-input"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
            />

            <label className="profile-label" htmlFor="confirm-password">
              Confirmer le nouveau mot de passe
            </label>

            <input
              id="confirm-password"
              className="profile-input"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
            />

            {passwordMessage && (
              <p className="profile-success">{passwordMessage}</p>
            )}

            {passwordError && (
              <p className="profile-error">{passwordError}</p>
            )}

            <button
              className="profile-submit"
              type="submit"
              disabled={savingPassword}
            >
              {savingPassword
                ? "Modification..."
                : "Modifier le mot de passe"}
            </button>
          </form>
        </section>
      </div>

      <footer className="profile-footer">
        <span>QUALITRACK · DATA INTELLIGENCE LAB</span>
        <span>
          Compte créé le{" "}
          {user?.created_at
            ? new Date(user.created_at).toLocaleDateString("fr-FR")
            : "—"}
        </span>
      </footer>
    </div>
  );
}

export default Profile;
