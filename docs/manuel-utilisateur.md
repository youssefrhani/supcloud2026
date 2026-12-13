# SUPCloud — Manuel utilisateur

SUPCloud est votre espace de stockage en ligne : vous pouvez y déposer, organiser, consulter et télécharger vos fichiers depuis un navigateur. Chaque compte dispose de **30 Go**.

## Sommaire

1. [Créer un compte et se connecter](#1-créer-un-compte-et-se-connecter)
2. [L'écran principal](#2-lécran-principal)
3. [Gérer les dossiers](#3-gérer-les-dossiers)
4. [Importer des fichiers](#4-importer-des-fichiers)
5. [Consulter un fichier](#5-consulter-un-fichier)
6. [Télécharger](#6-télécharger)
7. [Renommer et déplacer](#7-renommer-et-déplacer)
8. [La corbeille](#8-la-corbeille)
9. [Paramètres du compte](#9-paramètres-du-compte)
10. [Questions fréquentes](#10-questions-fréquentes)

---

## 1. Créer un compte et se connecter

![Page de connexion](images/connexion.png)

**Avec une adresse e-mail**

1. Sur la page de connexion, cliquez sur **Créer un compte**.
2. Saisissez votre nom, votre adresse e-mail et un mot de passe d'au moins 8 caractères, puis confirmez-le.
3. Cliquez sur **Créer mon compte** : vous êtes connecté directement.

Pour les visites suivantes, saisissez votre e-mail et votre mot de passe, puis cliquez sur **Se connecter**.

**Avec GitHub**

Si le bouton **Continuer avec GitHub** est affiché, cliquez dessus et autorisez SUPCloud sur la page GitHub. Un compte est créé automatiquement à la première connexion.

Vous avez déjà un compte SUPCloud avec la même adresse e-mail ? Pour protéger ce compte, il n'est pas relié automatiquement : connectez-vous avec votre mot de passe, puis associez GitHub depuis **Paramètres → Connexions** (voir [section 9](#9-paramètres-du-compte)).

**Se déconnecter** : bouton en forme de flèche de sortie, en bas de la barre latérale à côté de votre nom. Sur téléphone, il se trouve en haut à droite, à côté de votre initiale.

> Après 20 tentatives de connexion ou d'inscription en 15 minutes, les essais sont bloqués temporairement. Patientez quelques minutes avant de réessayer.

---

## 2. L'écran principal

![Mes fichiers](images/mes-fichiers.png)

- **Barre latérale** : accès à *Mes fichiers*, à la *Corbeille* et aux *Paramètres*.
- **Jauge de stockage** : espace utilisé et espace encore disponible sur vos 30 Go. Elle devient orange au-delà de 75 % et rouge au-delà de 90 %.
- **Fil d'Ariane** (en haut) : indique le dossier où vous êtes. Cliquez sur un niveau pour y revenir.
- **Barre d'outils** : *Nouveau dossier*, *Importer*, *Télécharger (ZIP)* (télécharge le dossier affiché).
- **Liste** : dossiers puis fichiers, triés par nom, avec la taille et la date de modification. Le bouton **⋮** au bout de chaque ligne ouvre le menu d'actions :
  - pour un dossier : *Ouvrir*, *Télécharger (ZIP)*, *Renommer*, *Déplacer vers…*, *Mettre à la corbeille* ;
  - pour un fichier : *Aperçu* (si le type est pris en charge), *Télécharger*, *Renommer*, *Déplacer vers…*, *Mettre à la corbeille*.

![Menu d'actions d'un fichier](images/menu.png)

L'interface s'adapte aux écrans de téléphone :

![Affichage mobile](images/mobile.png)

---

## 3. Gérer les dossiers

- **Créer** : cliquez sur **Nouveau dossier**, saisissez un nom, puis **Créer**. Le dossier est créé dans le dossier affiché.
- **Ouvrir** : cliquez sur son nom (ou double-cliquez sur la ligne).
- **Revenir en arrière** : utilisez le fil d'Ariane.

Deux éléments d'un même dossier ne peuvent pas porter le même nom (majuscules et minuscules sont considérées comme identiques). Un nom fait au plus 255 caractères ; les caractères `/` et `\` sont interdits.

Renommer, déplacer ou supprimer un dossier : voir les sections [7](#7-renommer-et-déplacer) et [8](#8-la-corbeille).

---

## 4. Importer des fichiers

![Import en cours](images/import.png)

Deux façons d'importer :

- cliquez sur **Importer** et sélectionnez un ou plusieurs fichiers ;
- ou **glissez-déposez** des fichiers depuis votre ordinateur sur la liste. Déposés sur un dossier de la liste, ils sont importés dans ce dossier.

Seuls des fichiers peuvent être importés : pour un dossier entier, créez-le d'abord dans SUPCloud puis importez son contenu.

Un panneau en bas à droite affiche la **progression de chaque fichier**. Vous pouvez annuler un import en cours avec **✕**. Les imports continuent si vous changez de dossier dans SUPCloud, mais **recharger ou fermer la page les interrompt**. Une fois tout terminé, fermez le panneau avec **✕**.

Si un fichier du même nom existe déjà, le nouveau est renommé automatiquement, par exemple `rapport (1).pdf`.

Un import est refusé si l'espace disponible est insuffisant (message « Espace de stockage insuffisant »).

---

## 5. Consulter un fichier

Cliquez sur le nom d'un fichier pour l'ouvrir dans la **visionneuse**, sans le télécharger :

| Type | Formats |
|---|---|
| Images | JPEG (`.jpg`, `.jpeg`), PNG, GIF, WebP |
| Vidéos | MP4, WebM (lecture avec avance rapide) |
| Texte | TXT, LOG |
| Markdown | `.md`, `.markdown` (affiché mis en forme) |
| Documents | PDF |

Vous pouvez aussi utiliser le menu **⋮ → Aperçu**.

![Aperçu d'un fichier Markdown](images/apercu.png)

![Aperçu d'une image](images/apercu-image.png)

Dans la visionneuse :

- **← / →** (ou les flèches sur les côtés) : fichier précédent / suivant du dossier ;
- bouton **Télécharger** en haut à droite ;
- **Échap**, **✕** ou un clic à côté du document : fermer.

Les autres types de fichiers sont simplement téléchargés quand on clique dessus.

---

## 6. Télécharger

- **Un fichier** : menu **⋮ → Télécharger**.
- **Un dossier complet** : menu **⋮ → Télécharger (ZIP)**. L'archive est créée au fil du téléchargement, ce qui fonctionne aussi pour de gros dossiers.
- **Le dossier affiché** : bouton **Télécharger (ZIP)** de la barre d'outils. À la racine, il télécharge tout votre espace. Le bouton est grisé quand le dossier est vide.

Les éléments de la corbeille ne sont pas inclus dans les archives.

---

## 7. Renommer et déplacer

**Renommer** : menu **⋮ → Renommer**, saisissez le nouveau nom, puis **Renommer**.

**Déplacer**, deux possibilités :

- **glisser-déposer** une ligne sur un dossier de la liste, ou sur un élément du fil d'Ariane (par exemple *Mes fichiers* pour remonter à la racine) ;
- menu **⋮ → Déplacer vers…**, choisissez le dossier de destination dans l'arborescence, puis **Déplacer ici**.

![Déplacer un fichier](images/deplacer.png)

Un dossier ne peut pas être déplacé dans l'un de ses propres sous-dossiers : ceux-ci n'apparaissent pas dans l'arborescence.

---

## 8. La corbeille

**Supprimer** un fichier ou un dossier : menu **⋮ → Mettre à la corbeille**, puis confirmez. Un dossier part à la corbeille avec tout son contenu.

![Corbeille](images/corbeille.png)

Depuis la page **Corbeille** :

- **Restaurer** : l'élément revient à son emplacement d'origine. Si un élément du même nom y a été créé entre-temps, l'élément restauré est renommé (`nom (1)`).
- **⊗ Supprimer définitivement** : supprime l'élément pour de bon, après confirmation.
- **Vider la corbeille** : supprime définitivement tous les éléments.

> ⚠️ Les éléments de la corbeille **comptent toujours** dans votre espace utilisé. Videz la corbeille pour libérer de la place. Une suppression définitive est **irréversible**.

---

## 9. Paramètres du compte

![Paramètres](images/parametres.png)

- **Profil** : modifier le nom affiché.
- **Stockage** : espace utilisé, disponible et quota total.
- **Changer le mot de passe** : saisissez le mot de passe actuel puis le nouveau (deux fois). Vos autres sessions ouvertes (autres navigateurs, autres appareils) sont déconnectées.
  - Si vous vous êtes inscrit uniquement avec GitHub, cette section s'appelle **Définir un mot de passe** : vous pourrez ensuite vous connecter aussi avec votre e-mail.
- **Connexions** :
  - **Associer** relie votre compte GitHub, pour vous connecter avec le bouton « Continuer avec GitHub ». C'est aussi la marche à suivre si GitHub vous indique qu'un compte SUPCloud utilise déjà votre adresse e-mail ;
  - **Dissocier** retire ce lien. Pour éviter de perdre l'accès à votre compte, cela n'est possible que si vous avez défini un mot de passe.

---

## 10. Questions fréquentes

**Le bouton « Continuer avec GitHub » n'apparaît pas.**
La connexion GitHub n'est pas configurée sur ce serveur. Voir le guide de déploiement dans la documentation technique.

**« Un compte SUPCloud utilise déjà cette adresse e-mail » quand je me connecte avec GitHub.**
Vous avez déjà créé un compte avec votre e-mail et un mot de passe. Connectez-vous avec ce mot de passe, puis **Paramètres → Connexions → Associer**. Ensuite, le bouton GitHub vous connectera à ce compte.

**Pourquoi mon espace utilisé n'a-t-il pas diminué après une suppression ?**
L'élément est dans la corbeille. Supprimez-le définitivement ou videz la corbeille.

**J'ai cliqué sur un fichier et il s'est téléchargé au lieu de s'ouvrir.**
Ce type de fichier n'est pas pris en charge par la visionneuse (voir la [section 5](#5-consulter-un-fichier)) : il est téléchargé pour que vous puissiez l'ouvrir avec une application de votre ordinateur.

**Un import a échoué avec « Espace de stockage insuffisant ».**
Le fichier ne tient pas dans l'espace restant. Videz la corbeille ou supprimez des fichiers, puis réessayez. Si plusieurs fichiers étaient importés ensemble, aucun n'a été enregistré : relancez l'import.

**J'ai été déconnecté.**
La session dure 7 jours. Elle se termine aussi après un changement de mot de passe effectué depuis un autre appareil.
