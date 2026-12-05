# Sid IA — V1

Plateforme d'IA généraliste : interface web (installable sur téléphone) + orchestrateur de modèles.

## Architecture
- **Frontend** (`web/`) : HTML/CSS/JS sans framework, hébergé sur GitHub Pages. Installable (manifest + icônes).
- **Backend** : Supabase
  - Auth e-mail / mot de passe (inscription, connexion, mot de passe oublié).
  - Postgres : `conversations`, `messages`, `memories`, `usage`, protégées par Row Level Security (chacun ne voit que ses données).
  - Edge Function `chat` : orchestrateur. Vérifie l'utilisateur, applique le quota quotidien, ajoute la mémoire, appelle Anthropic ou OpenAI et renvoie la réponse en flux continu. **Les clés API ne quittent jamais le serveur.**

## Modèles
| Nom affiché | Fournisseur | Modèle |
|---|---|---|
| Sid Rapide | Anthropic | claude-haiku-5-5 |
| Sid | Anthropic | claude-sonnet-5-5 |
| Sid Pro | Anthropic | claude-opus-5-5 |
| Sid GPT | OpenAI | secret `OPENAI_MODEL` (défaut gpt-4.1-mini) |
| Sid GPT Pro | OpenAI | secret `OPENAI_MODEL_PRO` (défaut gpt-4.1) |

Un modèle n'apparaît que si la clé de son fournisseur est configurée.

## Secrets (Supabase → Edge Functions → Secrets)
- `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`
- optionnels : `OPENAI_MODEL`, `OPENAI_MODEL_PRO`, `FREE_DAILY_LIMIT` (défaut 50)

## Fonctionnel en V1
Comptes, sidebar réductible, historique par périodes, recherche (titres + contenu), favoris, renommer / archiver / supprimer, accueil avec suggestions, réponses en flux continu, Markdown, tableaux, code coloré, formules (KaTeX), copier, régénérer, modifier un message, noter une réponse, exporter (Markdown + toutes mes données en JSON), pièces jointes (images, PDF, fichiers texte et code), dictée vocale (si le navigateur la permet), choix du modèle, mémoire contrôlée par l'utilisateur, thème clair / sombre, quota gratuit.

## Pas encore intégré (étapes suivantes)
Recherche Web, Word/Excel/PowerPoint, génération d'images, conversation vocale en temps réel, projets et espaces de travail, abonnements et paiements, connexion Google/Apple.
